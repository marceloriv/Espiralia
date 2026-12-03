import React, { useState, useEffect, useCallback, useMemo, useRef } from 'react';
import { useHoy } from '../utils/useHoy';
import { Eraser, Plus } from 'lucide-react';
import { sileo } from 'sileo';
import { confirmar } from '../utils/confirmar';
import type { PlannerBlock, DayOfWeek, TimeSlot, Priority, Profile, ViewType, HabitTrackerItem } from '../types';
import { StorageService, blockWeekKey } from '../services/storage';
import { PlannerDayColumn } from './planner/PlannerDayColumn';
import { PlannerBlockModal } from './planner/PlannerBlockModal';
import { PlannerSidebar, PlannerSubHeader } from './planner/PlannerSections';
import { HabitModal } from './habits/HabitModal';
import { Papel } from './common/Papel';
import { TINTE_DE_MODULO } from './common/tintes';
import { Pliego } from './common/Pliego';
import { isoWeekKey, isoWeekNumber, toLocalDateStr } from '../utils/localDate';
import styles from './PlannerView.module.css';

const DAY_NAMES = ['Lunes', 'Martes', 'Miércoles', 'Jueves', 'Viernes', 'Sábado', 'Domingo'];
const DAY_NUMS: DayOfWeek[] = [1, 2, 3, 4, 5, 6, 0];

function buildWeekCalendar(hoy: Date, weekOffset: number) {
  const currentDay = hoy.getDay();
  const distToMonday = currentDay === 0 ? -6 : 1 - currentDay;
  const monday = new Date(hoy);
  monday.setDate(hoy.getDate() + distToMonday + weekOffset * 7);

  const weekDays = DAY_NUMS.map((dayOfWeek, idx) => {
    const d = new Date(monday);
    d.setDate(monday.getDate() + idx);
    const dayNum = d.getDate();
    const monthShort = d.toLocaleString('es-ES', { month: 'short' });
    return {
      dayOfWeek,
      name: DAY_NAMES[idx],
      dateLabel: `${dayNum} ${monthShort}`,
      isToday: d.toDateString() === hoy.toDateString(),
    };
  });

  const sunday = new Date(monday);
  sunday.setDate(monday.getDate() + 6);
  const weekLabel = `${monday.getDate()} ${monday.toLocaleString('es-ES', { month: 'short' })} – ${sunday.getDate()} ${sunday.toLocaleString('es-ES', { month: 'short' })} ${sunday.getFullYear()}`;

  return { weekDays, weekLabel, weekKey: isoWeekKey(monday) };
}

interface PlannerViewProps {
  profileId?: string;
  profile?: Profile;
  onNavigate?: (view: ViewType) => void;
}

export const PlannerView: React.FC<PlannerViewProps> = ({ profileId: propProfileId, profile }) => {
  const hoy = useHoy();
  const profileId = profile?.id ?? propProfileId ?? '';
  const [blocks, setBlocks] = useState<PlannerBlock[]>(() => StorageService.getPlanner(profileId));
  const weekPriorities = StorageService.getTodos(profileId)
    .filter(t => t.status !== 'completada' && t.priority === 'alta')
    .slice(0, 3);
  const [weekOffset, setWeekOffset] = useState(0);
  const [priorityFilter, setPriorityFilter] = useState<'todas' | Priority>('todas');
  const [isModalOpen, setIsModalOpen] = useState(false);
  const [selectedDay, setSelectedDay] = useState<DayOfWeek | undefined>(1);
  const isFirstMount = useRef(true);
  const todayStr = toLocalDateStr(hoy);
  const [energyLevel, setEnergyLevel] = useState<string>(() => StorageService.getTodayMood(profileId, todayStr) ?? '');
  const [habits, setHabits] = useState<HabitTrackerItem[]>(() => StorageService.getHabits(profileId));
  const [isHabitModalOpen, setIsHabitModalOpen] = useState(false);
  const [editingHabit, setEditingHabit] = useState<HabitTrackerItem | null>(null);

  const loadBlocks = useCallback(() => {
    setBlocks(StorageService.getPlanner(profileId));
    setHabits(StorageService.getHabits(profileId));
  }, [profileId]);

  const handleToggleHabitDay = (habitId: string, dayIndex: number) => {
    StorageService.toggleHabitDay(profileId, habitId, dayIndex);
    setHabits(StorageService.getHabits(profileId));
  };

  const handleOpenHabit = (habit: HabitTrackerItem | null) => {
    setEditingHabit(habit);
    setIsHabitModalOpen(true);
  };

  const handleSaveHabit = (data: { id?: string; name: string; category?: string }) => {
    const existing = data.id ? habits.find(h => h.id === data.id) : undefined;
    if (existing) {
      StorageService.saveHabit({ ...existing, name: data.name, category: data.category });
    } else {
      StorageService.saveHabit({
        id: `habit-${Date.now()}`,
        profileId,
        name: data.name,
        category: data.category || 'General',
        daysCompleted: [false, false, false, false, false, false, false],
      });
    }
    setHabits(StorageService.getHabits(profileId));
    setIsHabitModalOpen(false);
  };

  const handleDeleteHabit = (habitId: string) => {
    StorageService.deleteHabit(profileId, habitId);
    setHabits(StorageService.getHabits(profileId));
    setIsHabitModalOpen(false);
  };

  const handleSelectEnergy = (value: string) => {
    setEnergyLevel(value);
    StorageService.setTodayMood(profileId, todayStr, value);
  };

  useEffect(() => {
    if (isFirstMount.current) {
      isFirstMount.current = false;
      return;
    }
    loadBlocks();
  }, [loadBlocks]);

  const { weekDays, weekLabel, weekKey } = useMemo(
    () => buildWeekCalendar(hoy, weekOffset),
    [weekOffset, hoy],
  );

  // Cada bloque pertenece a una semana ISO; los hábitos solo guardan las marcas de la semana en curso.
  const esSemanaActual = weekKey === isoWeekKey(hoy);
  const weekBlocks = blocks.filter(b => b.period === 'semanal' && blockWeekKey(b) === weekKey);

  const totalBlocks = weekBlocks.length;
  const completedBlocks = weekBlocks.filter(b => b.completed).length;
  const fulfillment = totalBlocks > 0 ? Math.round((completedBlocks / totalBlocks) * 100) : 0;

  const [editingBlock, setEditingBlock] = useState<PlannerBlock | undefined>(undefined);

  const handleOpenModal = (day?: DayOfWeek) => {
    setEditingBlock(undefined);
    setSelectedDay(day);
    setIsModalOpen(true);
  };

  const handleOpenEditBlock = (block: PlannerBlock) => {
    setEditingBlock(block);
    setIsModalOpen(true);
  };

  const handleSaveBlock = (data: {
    title: string;
    dayOfWeek?: DayOfWeek;
    timeSlot: TimeSlot;
    priority: Priority;
    time?: string;
    notes?: string;
  }) => {
    if (editingBlock) {
      // Editar conserva id, semana y estado; solo cambia lo que se ve en el formulario.
      StorageService.savePlanner({ ...editingBlock, ...data, weekKey: blockWeekKey(editingBlock) });
      sileo.success({ title: 'Bloque actualizado' });
      setEditingBlock(undefined);
      loadBlocks();
      return;
    }
    const newBlock: PlannerBlock = {
      id: `pb-${Date.now()}`,
      profileId,
      period: 'semanal',
      timeSlot: data.timeSlot,
      title: data.title,
      priority: data.priority,
      completed: false,
      dayOfWeek: data.dayOfWeek,
      time: data.time,
      notes: data.notes,
      weekKey,
    };

    StorageService.savePlanner(newBlock);
    sileo.success({ title: 'Bloque de enfoque guardado' });
    loadBlocks();
  };

  const handleToggleBlock = (block: PlannerBlock) => {
    StorageService.savePlanner({
      ...block,
      completed: !block.completed,
      weekKey: blockWeekKey(block),
    });
    sileo.info({ title: block.completed ? 'Bloque reabierto' : 'Bloque completado' });
    loadBlocks();
  };

  const handleDeleteBlock = (id: string) => {
    const target = blocks.find(b => b.id === id);
    confirmar(`¿Eliminar el bloque "${target?.title ?? ''}"?`, () => {
      StorageService.deletePlanner(profileId, id);
      sileo.success({ title: 'Bloque eliminado' });
      loadBlocks();
    });
  };

  const handleClearWeek = () => {
    const weeklyCount = weekBlocks.length;
    if (weeklyCount === 0) {
      sileo.info({ title: 'No hay bloques que limpiar' });
      return;
    }
    confirmar(`Se borrarán los ${weeklyCount} bloques de la semana.`, () => {
      StorageService.clearWeeklyPlanner(profileId, weekKey);
      sileo.success({ title: 'Semana limpia' });
      loadBlocks();
    }, 'Borrar');
  };

  const filteredBlocks = priorityFilter === 'todas'
    ? weekBlocks
    : weekBlocks.filter(b => b.priority === priorityFilter);

  const legacyBlocks = filteredBlocks.filter(b => b.dayOfWeek === undefined);

  return (
    <div className={styles.plannerWrapper}>
      {/* Cabecera Editorial Stitch */}
      <div className={styles.editorialHeader}>
        <div className={styles.headerLeft}>
          <Papel as="span" forma="pieza" tinte={TINTE_DE_MODULO.planner} className={styles.weekTag}>
            Semana {isoWeekNumber(hoy)}
          </Papel>
          <h1 className={styles.plannerMainHeading}>plan de enfoque y agenda semanal.</h1>
          <h2 className={styles.pageTitle}>Planner Semanal</h2>
        </div>

        {/* Post-it manuscrito con chincheta */}
        <div className={styles.stickyAphorism}>
          <div className={styles.brassPin} aria-hidden="true" />
          <p className={styles.stickyText}>Disciplina hoy, paz mañana.</p>
        </div>
      </div>

      {/* Píldoras de Filtro por Área y Botón Principal */}
      <div className={styles.areaFilterBar}>
        <div className={styles.heroActions}>
          <button type="button" className={styles.clearWeekBtn} onClick={handleClearWeek}>
            <Eraser size={16} aria-hidden="true" />
            <span>Limpiar semana</span>
          </button>
          <button
            type="button"
            className={styles.addBlockHeroBtn}
            onClick={() => handleOpenModal(1)}
          >
            <Plus size={16} aria-hidden="true" />
            <span>+ Agregar Bloque de Enfoque</span>
          </button>
        </div>
      </div>

      <PlannerSubHeader
        weekLabel={weekLabel}
        priorityFilter={priorityFilter}
        fulfillment={fulfillment}
        onPrevWeek={() => setWeekOffset(prev => prev - 1)}
        onTodayWeek={() => setWeekOffset(0)}
        onNextWeek={() => setWeekOffset(prev => prev + 1)}
        onPriorityChange={setPriorityFilter}
      />

      {/* Grid Principal & Barra Lateral Stitch */}
      <div className={styles.mainContent}>
        <section className={styles.gridArea} aria-label="Grilla semanal de bloques">
          <Pliego as="div" className={styles.weekPliego}>
            <div className={styles.weeklyGrid}>
              {legacyBlocks.length > 0 && (
                <PlannerDayColumn
                  key="col-legacy"
                  dayName="Sin día asignado"
                  dateLabel="Legado"
                  blocks={legacyBlocks}
                  onAddBlock={() => handleOpenModal(undefined)}
                  onToggleBlock={handleToggleBlock}
                  onDeleteBlock={handleDeleteBlock}
                  onEditBlock={handleOpenEditBlock}
                />
              )}

              {weekDays.map(day => (
                <PlannerDayColumn
                  key={day.dayOfWeek}
                  dayName={day.name}
                  dateLabel={day.dateLabel}
                  isToday={day.isToday}
                  blocks={filteredBlocks.filter(b => b.dayOfWeek === day.dayOfWeek)}
                  onAddBlock={() => handleOpenModal(day.dayOfWeek)}
                  onToggleBlock={handleToggleBlock}
                  onDeleteBlock={handleDeleteBlock}
                  onEditBlock={handleOpenEditBlock}
                />
              ))}
            </div>
          </Pliego>
        </section>

        <PlannerSidebar
          profileId={profileId}
          weekPriorities={weekPriorities}
          habits={habits}
          esSemanaActual={esSemanaActual}
          energyLevel={energyLevel}
          onOpenHabit={handleOpenHabit}
          onToggleHabitDay={handleToggleHabitDay}
          onSelectEnergy={handleSelectEnergy}
          onGoalsChange={loadBlocks}
        />
      </div>

      <HabitModal
        isOpen={isHabitModalOpen}
        habit={editingHabit}
        onClose={() => setIsHabitModalOpen(false)}
        onSave={handleSaveHabit}
        onDelete={handleDeleteHabit}
      />

      {isModalOpen && (
        <PlannerBlockModal
          key={editingBlock?.id ?? `${selectedDay ?? 'none'}`}
          isOpen={isModalOpen}
          initialDay={selectedDay}
          initialBlock={editingBlock}
          onClose={() => setIsModalOpen(false)}
          onSave={handleSaveBlock}
        />
      )}
    </div>
  );
};
