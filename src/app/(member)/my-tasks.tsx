import { TasksHubView } from '@/components/screens/TasksHubView';
export default function MemberMyTasksScreen() {
  return <TasksHubView title="My Tasks" subtitle="Individual, assigned & team-shared" defaultScope="mine" />;
}
