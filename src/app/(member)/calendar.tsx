import { TasksHubView } from '@/components/screens/TasksHubView';
export default function MemberCalendarScreen() {
  return <TasksHubView title="Calendar & Agenda" subtitle="Deadlines & daily schedule" defaultScope="mine" initialViewMode="calendar" />;
}
