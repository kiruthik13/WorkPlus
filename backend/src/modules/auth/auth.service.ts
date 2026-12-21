import {
  Injectable,
  UnauthorizedException,
  ServiceUnavailableException,
} from '@nestjs/common';
import { ConfigService } from '@nestjs/config';
import { createClient, SupabaseClient } from '@supabase/supabase-js';
import { DatabaseService } from '../../database/database.service';
import { AuthenticatedActor, Role } from '../../common/types/domain.types';

interface ProfileRow {
  id: string;
  auth_user_id: string | null;
  organization_id: string;
  email: string;
  name: string;
  role: Role;
  manager_id: string | null;
  is_active: boolean;
  team_id: string | null;
  managed_team_ids: string[];
}

@Injectable()
export class AuthService {
  private readonly supabase: SupabaseClient | null;
  private readonly adminSupabase: SupabaseClient | null;

  constructor(
    private readonly configService: ConfigService,
    private readonly db: DatabaseService,
  ) {
    const url = this.configService.get<string>('supabaseUrl');
    const anonKey = this.configService.get<string>('supabaseAnonKey');
    const serviceKey = this.configService.get<string>('supabaseServiceRoleKey');
    this.supabase =
      url && anonKey
        ? createClient(url, anonKey, {
            auth: { persistSession: false, autoRefreshToken: false },
          })
        : null;
    this.adminSupabase =
      url && serviceKey
        ? createClient(url, serviceKey, {
            auth: { persistSession: false, autoRefreshToken: false },
          })
        : null;
  }

  private ensureSupabase(): SupabaseClient {
    if (!this.supabase) {
      throw new ServiceUnavailableException(
        'Supabase Auth client is not configured on this server.',
      );
    }
    return this.supabase;
  }

  async login(email: string, password: string) {
    const client = this.ensureSupabase();
    const { data, error } = await client.auth.signInWithPassword({
      email: email.trim().toLowerCase(),
      password,
    });

    if (error || !data.session || !data.user) {
      throw new UnauthorizedException('Invalid company credentials.');
    }

    const actor = await this.loadActorByAuthUser(data.user.id, data.user.email ?? email);
    try {
      await this.db.withActorTransaction(actor, async (client) => {
        await client.query(`SELECT public.record_profile_login($1, $2)`, [
          actor.organizationId,
          actor.profileId,
        ]);
        await client.query(
          `INSERT INTO audit_logs (organization_id, actor_id, action, entity_type, entity_id, metadata)
           VALUES ($1, $2, 'USER_LOGIN', 'auth', $2, $3::jsonb)`,
          [
            actor.organizationId,
            actor.profileId,
            JSON.stringify({ email: actor.email, role: actor.role }),
          ],
        );
      });
    } catch {
      // Never block valid authentication if activity logging fails transiently.
    }
    return {
      accessToken: data.session.access_token,
      refreshToken: data.session.refresh_token,
      expiresAt: data.session.expires_at,
      actor,
    };
  }

  async refresh(refreshToken: string) {
    const client = this.ensureSupabase();
    const { data, error } = await client.auth.refreshSession({
      refresh_token: refreshToken,
    });
    if (error || !data.session || !data.user) {
      throw new UnauthorizedException('Session expired. Please sign in again.');
    }

    const actor = await this.loadActorByAuthUser(data.user.id, data.user.email ?? '');
    return {
      accessToken: data.session.access_token,
      refreshToken: data.session.refresh_token,
      expiresAt: data.session.expires_at,
      actor,
    };
  }

  async verifyAccessToken(token: string): Promise<AuthenticatedActor> {
    const client = this.ensureSupabase();
    const { data, error } = await client.auth.getUser(token);
    if (error || !data.user) {
      throw new UnauthorizedException('Invalid or expired access token.');
    }
    return this.loadActorByAuthUser(data.user.id, data.user.email ?? '');
  }

  async logout(token: string): Promise<{ success: boolean }> {
    if (this.supabase && token) {
      await this.supabase.auth.signOut();
    }
    return { success: true };
  }

  async changePassword(
    actor: AuthenticatedActor,
    currentPassword: string,
    newPassword: string,
  ): Promise<{ changed: boolean }> {
    const client = this.ensureSupabase();
    if (!this.adminSupabase) {
      throw new ServiceUnavailableException('Admin auth client not configured.');
    }

    const { error: verifyErr } = await client.auth.signInWithPassword({
      email: actor.email,
      password: currentPassword,
    });
    if (verifyErr) {
      throw new UnauthorizedException('Current password is incorrect.');
    }

    const { error: updateErr } = await this.adminSupabase.auth.admin.updateUserById(
      actor.authUserId,
      { password: newPassword },
    );
    if (updateErr) {
      throw new ServiceUnavailableException(`Password update failed: ${updateErr.message}`);
    }

    return { changed: true };
  }

  async loadActorByAuthUser(
    authUserId: string,
    email: string,
  ): Promise<AuthenticatedActor> {
    const res = await this.db.query<ProfileRow>(
      `SELECT id, auth_user_id, organization_id, email, name, role,
              manager_id, is_active, team_id, managed_team_ids
       FROM auth_lookup_profile($1::uuid, $2::text)`,
      [authUserId, email],
    );

    const row = res.rows[0];
    if (!row) {
      throw new UnauthorizedException('Employee profile not provisioned.');
    }

    return {
      profileId: row.id,
      authUserId: row.auth_user_id ?? authUserId,
      organizationId: row.organization_id,
      email: row.email,
      name: row.name,
      role: row.role,
      teamId: row.team_id,
      managedTeamIds: row.managed_team_ids ?? [],
      managerId: row.manager_id,
      isActive: row.is_active,
    };
  }
}
