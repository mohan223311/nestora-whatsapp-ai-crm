# Frontend Specification

## App shell
- Desktop-first responsive layout.
- Sidebar: Overview, Inbox, Contacts, Leads, Pipeline, Properties, Site Visits, Follow-ups, Analytics, Settings.
- Top bar: organization switcher, global search, notifications, profile.
- Use shadcn/ui primitives and consistent spacing/typography.
- Use server components for initial reads where appropriate; client components for interactive surfaces.

## Pages

### Overview `/overview`
KPI cards: new leads, qualified leads, visits booked, wins, pending follow-ups. Charts: leads by stage, lead source, trend over time. Recent activity and today's visits.

### Inbox `/inbox`
Three-pane layout: conversation list, message thread, contact/lead sidebar. Features: search, unread filter, assignment, AI/human toggle, send text/template, internal note, status, delivery indicators. Realtime updates with safe subscription filters.

### Contacts `/contacts`
Search/filter table. Contact detail route `/contacts/[id]` with profile, preferences, leads, conversation timeline, properties shared, notes, visits and follow-ups.

### Leads `/leads`
Table view with stage, intent, budget, location, assigned agent, last activity and next follow-up. Filters and bulk assignment (role restricted).

### Pipeline `/pipeline`
Drag-and-drop Kanban grouped by lead stage. Cards show name, budget, location, property type, assigned agent and next follow-up. Persist stage changes and add activity. Handle optimistic rollback.

### Properties `/properties`
Grid/table toggle, filters, create/edit form, archive action, image upload, status and property detail page. Image uploads use organization-scoped storage paths.

### Site Visits `/appointments`
Calendar/list view, filters by status/agent/property, create/edit/cancel, conflict validation.

### Follow-ups `/follow-ups`
List/calendar, due/overdue filters, create/snooze/complete/cancel, status and attempt details.

### Analytics `/analytics`
Date range, agent and source filters. Define each metric and use server-side aggregation.

### Settings `/settings`
Business profile, team, roles, WhatsApp integration state, AI configuration, pipeline labels, business hours, approved template registry and follow-up rules.

## Reusable components
- `AppSidebar`, `Topbar`, `PageHeader`
- `StatCard`, `DateRangePicker`
- `DataTable`, `EmptyState`, `ErrorState`, `LoadingSkeleton`
- `ConversationList`, `MessageThread`, `MessageComposer`
- `ContactProfilePanel`, `LeadCard`, `KanbanColumn`
- `PropertyCard`, `PropertyForm`, `ImageUploader`
- `AppointmentDialog`, `FollowupForm`, `ConfirmDialog`

## UX states
Every async page must handle loading, empty, error and unauthorized states. Use toast feedback for successful/failed mutations. Forms must validate on client and server. Do not show actions user is not authorized to perform.
