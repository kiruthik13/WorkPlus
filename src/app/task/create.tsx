import React from 'react';
import { useLocalSearchParams } from 'expo-router';
import { TaskCreateFormView } from '@/components/screens/TaskCreateFormView';

export default function CreateTaskModalScreen() {
  const params = useLocalSearchParams<{ parentTaskId?: string; dueDate?: string }>();
  return <TaskCreateFormView initialParentTaskId={params.parentTaskId} initialDueDate={params.dueDate} />;
}
