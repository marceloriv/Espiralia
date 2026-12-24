import React, { useState, useEffect, useCallback, useMemo, useRef } from 'react';
import { useHoy } from '../utils/useHoy';
import { useHabitTracker } from '../utils/useHabitTracker';
import { Eraser, Plus } from 'lucide-react';
import { sileo } from 'sileo';
import { confirmar } from '../utils/confirmar';
import type { PlannerBlock, DayOfWeek, TimeSlot, Priority, Profile } from '../types';
import { StorageService, blockWeekKey } from '../services/storage';
import { PlannerDayColumn } from './planner/PlannerDayColumn';
import { PlannerBlockModal } from './planner/PlannerBlockModal';
import { PlannerSidebar, PlannerSubHeader } from './planner/PlannerSections';
import { HabitModal } from './habits/HabitModal';
import { Papel } from './common/Papel';
import { TINTE_DE_MODULO } from './common/tintes';
import { Pliego } from './common/Pliego';
import { isoWeekKey, isoWeekNumber, isoWeekOffset, toLocalDateStr } from '../utils/localDate';
import { useSessionFilter } from '../utils/sessionNavigation';
import { useTargetLanding } from '../utils/useTargetLanding';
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
}

const loadWeekPriorities = (profileId: string) =>
  StorageService.getTodos(profileId)
    .filter(t => t.status !== 'completada' && t.priority === 'alta')
    .slice(0, 3);

// WCAG 2.4.11: Chrome no desplaza un control que ya asoma en la grilla, aunque quede bajo el desvanecido.
// Con el ratón no se mueve nada: el control se correría bajo el puntero.
const traerFoco = (e: FocusEvent) => {
  const control = e.target as Element;
  if (control.matches(':focus-visible')) control.scrollIntoView?.({ block: 'nearest', inline: 'nearest' });
};
// Por ref y no como onFocus: la grilla es una región, no un control.
const mostrarFocoDeTeclado = (area: HTMLElement | null) => {
  area?.addEventListener('focusin', traerFoco);
  return () => area?.removeEventListener('focusin', traerFoco);
};

export const PlannerView: React.FC<PlannerViewProps> = ({ profileId: propProfileId, profile }) => {
  const hoy = useHoy();
  const profileId = profile?.id ?? propProfileId ?? '';
  const [blocks, setBlocks] = useState<PlannerBlock[]>(() => StorageService.getPlanner(profileId));
  const [weekPriorities, setWeekPriorities] = useState(() => loadWeekPriorities(profileId));
  const [sessionFilters, setSessionFilters] = useSessionFilter('planner', () => ({
    weekOffset: 0,
    priorityFilter: 'todas',
  }));
  const { weekOffset, priorityFilter } = sessionFilters;
  const setWeekOffset = useCallback(
    (updater: number | ((prev: number) => number)) =>
      setSessionFilters(prev => ({
        ...prev,
        weekOffset: typeof updater === 'function' ? updater(prev.weekOffset) : updater,
      })),
    [setSessionFilters],
  );
  const setPriorityFilter = useCallback(
    (nextPriority: 'todas' | Priority) =>
      setSessionFilters(prev => ({ ...prev, priorityFilter: nextPriority })),
    [setSessionFilters],
  );
  const containerRef = useRef<HTMLDivElement>(null);
  const [isModalOpen, setIsModalOpen] = useState(false);
  const [selectedDay, setSelectedDay] = useState<DayOfWeek | undefined>(1);
  const isFirstMountRef = useRef(true);
  const todayStr = toLocalDateStr(hoy);
  const [energyLevel, setEnergyLevel] = useState<string>(() => StorageService.getTodayMood(profileId, todayStr) ?? '');
  const [diaSincronizado, setDiaSincronizado] = useState(todayStr);
  if (diaSincronizado !== todayStr) {
    setDiaSincronizado(todayStr);
    setEnergyLevel(StorageService.getTodayMood(profileId, todayStr) ?? '');
  }
  const {
    habits, reloadHabits, isHabitModalOpen, editingHabit, closeHabitModal,
    handleToggleHabitDay, handleOpenHabit, handleSaveHabit, handleDeleteHabit,
  } = useHabitTracker(profileId);

  const loadBlocks = useCallback(() => {
    setBlocks(StorageService.getPlanner(profileId));
    setWeekPriorities(loadWeekPriorities(profileId));
    reloadHabits();
  }, [profileId, reloadHabits]);

  const handleSelectEnergy = (value: string) => {
    if (StorageService.setTodayMood(profileId, todayStr, value) === false) return;
    setEnergyLevel(value);
  };

  useEffect(() => {
    if (isFirstMountRef.current) {
      isFirstMountRef.current = false;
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
  const weekBlocks = blocks.filter(b => b.period === 'semanal' && blockWeekKey(b, hoy) === weekKey);

  const totalBlocks = weekBlocks.length;
  const completedBlocks = weekBlocks.filter(b => b.completed).length;
  const fulfillment = totalBlocks > 0 ? Math.round((completedBlocks / totalBlocks) * 100) : 0;

  const [editingBlock, setEditingBlock] = useState<PlannerBlock | undefined>(undefined);

  const { isPinned, clearPinnedTarget, landNonce } = useTargetLanding({
    view: 'planner',
    entityTypes: ['planner', 'goal'],
    ready: true,
    exists: (jump) => {
      if (jump.entityType === 'goal') {
        return StorageService.getGoals(profileId).some(g => g.id === jump.entityId);
      }
      return StorageService.getPlanner(profileId).some(b => b.id === jump.entityId);
    },
    onBeforeLand: (jump) => {
      closeHabitModal();
      setIsModalOpen(false);
      setEditingBlock(undefined);
      if (jump.entityType === 'planner') {
        const block = StorageService.getPlanner(profileId).find(b => b.id === jump.entityId);
        if (block?.period === 'mensual') {
          setEditingBlock(block);
          setIsModalOpen(true);
        } else if (block) {
          setWeekOffset(isoWeekOffset(hoy, blockWeekKey(block, hoy)));
        }
      }
      loadBlocks();
    },
    containerRef,
  });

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
      const nextWeekKey =
        editingBlock.period === 'mensual' ? editingBlock.weekKey : blockWeekKey(editingBlock, hoy);
      if (StorageService.savePlanner({ ...editingBlock, ...data, weekKey: nextWeekKey }) === false) return false;
      sileo.success({ title: 'Bloque actualizado' });
      setEditingBlock(undefined);
      loadBlocks();
      return true;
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

    if (StorageService.savePlanner(newBlock) === false) return false;
    sileo.success({ title: 'Bloque de enfoque guardado' });
    loadBlocks();
    return true;
  };

  const handleToggleBlock = (block: PlannerBlock) => {
    if (
      StorageService.savePlanner({
        ...block,
        completed: !block.completed,
        weekKey: blockWeekKey(block, hoy),
      }) === false
    ) {
      return;
    }
    sileo.info({ title: block.completed ? 'Bloque reabierto' : 'Bloque completado' });
    loadBlocks();
  };

  const handleDeleteBlock = (id: string) => {
    const target = blocks.find(b => b.id === id);
    confirmar(`¿Eliminar el bloque "${target?.title ?? ''}"?`, () => {
      if (StorageService.deletePlanner(profileId, id) === false) return;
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
      if (StorageService.clearWeeklyPlanner(profileId, weekKey) === 0) return;
      sileo.success({ title: 'Semana limpia' });
      loadBlocks();
    }, 'Borrar');
  };

  const filteredBlocks = priorityFilter === 'todas'
    ? weekBlocks
    : weekBlocks.filter(b => b.priority === priorityFilter || isPinned('planner', b.id));

  const legacyBlocks = filteredBlocks.filter(b => b.dayOfWeek === undefined);

  return (
    <div ref={containerRef} className={styles.plannerWrapper}>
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
        onPrevWeek={() => {
          clearPinnedTarget();
          setWeekOffset(prev => prev - 1);
        }}
        onTodayWeek={() => {
          clearPinnedTarget();
          setWeekOffset(0);
        }}
        onNextWeek={() => {
          clearPinnedTarget();
          setWeekOffset(prev => prev + 1);
        }}
        onPriorityChange={(nextPriority) => {
          clearPinnedTarget();
          setPriorityFilter(nextPriority);
        }}
      />

      {/* Grid Principal & Barra Lateral Stitch */}
      <div className={styles.mainContent}>
        <section className={styles.gridArea} aria-label="Grilla semanal de bloques" ref={mostrarFocoDeTeclado}>
          <Pliego as="div" className={styles.weekPliego}>
            <div className={styles.weeklyGrid}>
              {legacyBlocks.length > 0 && (
                <PlannerDayColumn
                  key="col-legacy"
                  dayName="Sin día asignado"
                  dateLabel="Legado"
                  blocks={legacyBlocks}
                  onAddBlock={() => handleOpenModal()}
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
          landNonce={landNonce}
        />
      </div>

      <HabitModal
        isOpen={isHabitModalOpen}
        habit={editingHabit}
        onClose={closeHabitModal}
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
