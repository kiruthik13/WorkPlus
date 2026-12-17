import { TasksHubView } from '@/components/screens/TasksHubView';
export default function ManagerMyWorkScreen() {
  return <TasksHubView title="My Work" subtitle="Personal & delegated tasks" defaultScope="mine" />;
}
