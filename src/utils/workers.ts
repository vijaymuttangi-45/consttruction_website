export function filterWorkersAssignedToProject<T extends { assigned_project_id: string | null }>(
  workers: readonly T[],
  projectId: string
): T[] {
  if (!projectId) return [];
  return workers.filter((worker) => worker.assigned_project_id === projectId);
}
