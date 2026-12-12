import { useCallback, useState } from 'react';
import { StorageService } from '../services/storage';
import type { HabitTrackerItem } from '../types';

/** Estado y acciones del tracker de hábitos, compartidos por el Dashboard y el Planner. */
export const useHabitTracker = (profileId: string) => {
  const [habits, setHabits] = useState<HabitTrackerItem[]>(() => StorageService.getHabits(profileId));
  const [isHabitModalOpen, setIsHabitModalOpen] = useState(false);
  const [editingHabit, setEditingHabit] = useState<HabitTrackerItem | null>(null);

  const reloadHabits = useCallback(() => setHabits(StorageService.getHabits(profileId)), [profileId]);

  const handleToggleHabitDay = (habitId: string, dayIndex: number) => {
    if (StorageService.toggleHabitDay(profileId, habitId, dayIndex) === false) return;
    reloadHabits();
  };

  const handleOpenHabit = (habit: HabitTrackerItem | null) => {
    setEditingHabit(habit);
    setIsHabitModalOpen(true);
  };

  const handleSaveHabit = (data: { id?: string; name: string; category?: string }) => {
    const existing = data.id ? habits.find(h => h.id === data.id) : undefined;
    const saved = existing
      ? StorageService.saveHabit({ ...existing, name: data.name, category: data.category })
      : StorageService.saveHabit({
          id: `habit-${Date.now()}`,
          profileId,
          name: data.name,
          category: data.category || 'General',
          daysCompleted: [false, false, false, false, false, false, false],
        });
    if (saved === false) return;
    reloadHabits();
    setIsHabitModalOpen(false);
  };

  const handleDeleteHabit = (habitId: string) => {
    if (StorageService.deleteHabit(profileId, habitId) === false) return;
    reloadHabits();
    setIsHabitModalOpen(false);
  };

  return {
    habits,
    reloadHabits,
    isHabitModalOpen,
    editingHabit,
    closeHabitModal: () => setIsHabitModalOpen(false),
    handleToggleHabitDay,
    handleOpenHabit,
    handleSaveHabit,
    handleDeleteHabit,
  };
};
