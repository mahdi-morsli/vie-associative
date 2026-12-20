export const USER_ROLES = ['student', 'association_manager', 'admin'] as const;
export type UserRole = (typeof USER_ROLES)[number];

export const ROLE_LABELS: Record<UserRole, string> = {
  student: 'Étudiant',
  association_manager: 'Responsable associatif',
  admin: 'Administrateur',
};

export const EVENT_CATEGORIES = ['sport', 'culture', 'soiree', 'conference', 'atelier', 'solidarite', 'autre'] as const;
export type EventCategory = (typeof EVENT_CATEGORIES)[number];

export const CATEGORY_LABELS: Record<EventCategory, string> = {
  sport: 'Sport',
  culture: 'Culture',
  soiree: 'Soirée',
  conference: 'Conférence',
  atelier: 'Atelier',
  solidarite: 'Solidarité',
  autre: 'Autre',
};

export const REGISTRATION_STATUSES = ['confirmed', 'cancelled'] as const;
export type RegistrationStatus = (typeof REGISTRATION_STATUSES)[number];

export const STATUS_LABELS: Record<RegistrationStatus, string> = {
  confirmed: 'Confirmée',
  cancelled: 'Annulée',
};
