import { SetMetadata } from '@nestjs/common';
import { Role } from '../types/domain.types';

export const ROLES_KEY = 'workpulse_roles';
export const Roles = (...roles: Role[]) => SetMetadata(ROLES_KEY, roles);

export const IS_PUBLIC_KEY = 'workpulse_is_public';
export const Public = () => SetMetadata(IS_PUBLIC_KEY, true);
