import { Module } from '@nestjs/common';
import { ConfigModule } from '@nestjs/config';
import { APP_FILTER, APP_GUARD, APP_INTERCEPTOR } from '@nestjs/core';
import { loadEnvConfig } from './config/env.config';
import { DatabaseModule } from './database/database.module';
import { GlobalHttpExceptionFilter } from './common/filters/http-exception.filter';
import { StructuredLoggingInterceptor } from './common/interceptors/logging.interceptor';
import { IntranetGuard } from './common/guards/intranet.guard';
import { JwtAuthGuard } from './common/guards/auth.guard';
import { RateLimitGuard } from './common/guards/rate-limit.guard';
import { RolesGuard } from './common/guards/roles.guard';
import { AuditModule } from './modules/audit/audit.module';
import { NotificationsModule } from './modules/notifications/notifications.module';
import { AuthModule } from './modules/auth/auth.module';
import { OrganizationsModule } from './modules/organizations/organizations.module';
import { NetworkModule } from './modules/network/network.module';
import { UsersModule } from './modules/users/users.module';
import { TeamsModule } from './modules/teams/teams.module';
import { ProjectsModule } from './modules/projects/projects.module';
import { TasksModule } from './modules/tasks/tasks.module';
import { WorkloadModule } from './modules/workload/workload.module';
import { AnalyticsModule } from './modules/analytics/analytics.module';
import { ReportsModule } from './modules/reports/reports.module';
import { WorkLogsModule } from './modules/work-logs/work-logs.module';
import { AttachmentsModule } from './modules/attachments/attachments.module';
import { IntelligenceModule } from './modules/intelligence/intelligence.module';

@Module({
  imports: [
    ConfigModule.forRoot({
      isGlobal: true,
      load: [loadEnvConfig],
    }),
    DatabaseModule,
    AuditModule,
    NotificationsModule,
    AuthModule,
    OrganizationsModule,
    NetworkModule,
    UsersModule,
    TeamsModule,
    ProjectsModule,
    TasksModule,
    WorkloadModule,
    AnalyticsModule,
    ReportsModule,
    WorkLogsModule,
    AttachmentsModule,
    IntelligenceModule,
  ],
  providers: [
    { provide: APP_FILTER, useClass: GlobalHttpExceptionFilter },
    { provide: APP_INTERCEPTOR, useClass: StructuredLoggingInterceptor },
    { provide: APP_GUARD, useClass: IntranetGuard },
    { provide: APP_GUARD, useClass: RateLimitGuard },
    { provide: APP_GUARD, useClass: JwtAuthGuard },
    { provide: APP_GUARD, useClass: RolesGuard },
  ],
})
export class AppModule {}
