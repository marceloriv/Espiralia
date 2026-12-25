import React, { useState, useEffect, useCallback, useMemo, useRef } from 'react';
import { useHoy } from '../utils/useHoy';
import { Plus, Flag, ShieldCheck } from 'lucide-react';
import { sileo } from 'sileo';
import { useEscapeKey } from '../utils/useEscapeKey';
import { confirmar } from '../utils/confirmar';
import { useSessionFilter, useSessionNavigation } from '../utils/sessionNavigation';
import { useTargetLanding } from '../utils/useTargetLanding';
import type { TodoItem, Priority, Area, TaskStatus, Profile, ViewType, AgendaEvent, FilterStatus } from '../types';
import { StorageService } from '../services/storage';
import { isoWeekNumber, toLocalDateStr } from '../utils/localDate';
import { criticalTodos, upcomingOccurrences } from './dashboard/dashboardData';
import { AreaIntegratedWorkspace } from './todo/AreaIntegratedWorkspace';
import { TodoEditModal } from './todo/TodoEditModal';
import {
  TodoAreaModal,
  TodoAreaTabs,
  TodoSidebar,
  TodoTaskList,
  TodoTopPriorities,
} from './todo/TodoSections';
import { Papel } from './common/Papel';
import { TINTE_DE_MODULO } from './common/tintes';
import styles from './TodoView.module.css';

const COLOR_PALETTE = ['#e8a55a', '#8e1ea2', '#5db8a6', '#7b8c9e', '#5a826d', '#9c4a3b'];

interface TodoViewProps {
  profileId?: string;
  profile?: Profile;
  onNavigate?: (view: ViewType) => void;
}

export const TodoView: React.FC<TodoViewProps> = ({ profileId: propProfileId, profile, onNavigate }) => {
  const hoy = useHoy();
  const profileId = profile?.id ?? propProfileId ?? '';
  const [areas, setAreas] = useState<Area[]>(() => StorageService.getAreas(profileId));
  const [todos, setTodos] = useState<TodoItem[]>(() => StorageService.getTodos(profileId));
  const [sessionFilters, setSessionFilters] = useSessionFilter('todo', () => ({
    selectedAreaId: 'todas',
    filterStatus: 'todas',
  }));
  const { selectedAreaId, filterStatus } = sessionFilters;
  const setSelectedAreaId = useCallback(
    (updater: string | ((prev: string) => string)) =>
      setSessionFilters(prev => ({
        ...prev,
        selectedAreaId: typeof updater === 'function' ? updater(prev.selectedAreaId) : updater,
      })),
    [setSessionFilters],
  );
  const setFilterStatus = useCallback(
    (nextStatus: FilterStatus) => setSessionFilters(prev => ({ ...prev, filterStatus: nextStatus })),
    [setSessionFilters],
  );
  const containerRef = useRef<HTMLDivElement>(null);
  const sessionNav = useSessionNavigation();

  // Formulario de nueva tarea: en la sesión, para no perder lo escrito al cambiar de vista.
  const [draft, setDraft] = useSessionFilter('todoDraft', () => ({
    title: '',
    areaId: areas[0]?.id || '',
    priority: 'media',
    dueDate: '',
  }));
  // El área del borrador pudo borrarse mientras tanto.
  const areaForNew = areas.some(a => a.id === draft.areaId) ? draft.areaId : (areas[0]?.id ?? '');

  // Modal de nueva área
  const [isAreaModalOpen, setIsAreaModalOpen] = useState(false);
  useEscapeKey(() => setIsAreaModalOpen(false), isAreaModalOpen);
  const [newAreaName, setNewAreaName] = useState('');
  const [newAreaColor, setNewAreaColor] = useState(COLOR_PALETTE[0]);
  // null: el modal crea un área nueva; con un área, la edita.
  const [editingArea, setEditingArea] = useState<Area | null>(null);
  const [editingTodo, setEditingTodo] = useState<TodoItem | null>(null);

  // Edición rápida de fecha en fila
  const [editingDueDateId, setEditingDueDateId] = useState<string | null>(null);

  const todayStr = toLocalDateStr(hoy);

  // Nivel de energía en tarjeta mini reminders
  // Sin registro del día no hay nivel elegido: se muestra "Sin registrar".
  const [energyLevel, setEnergyLevel] = useState<string>(() => StorageService.getTodayMood(profileId, todayStr) ?? '');
  const [diaSincronizado, setDiaSincronizado] = useState(todayStr);
  if (diaSincronizado !== todayStr) {
    setDiaSincronizado(todayStr);
    setEnergyLevel(StorageService.getTodayMood(profileId, todayStr) ?? '');
  }
  const [events, setEvents] = useState<AgendaEvent[]>(() => StorageService.getEvents(profileId));

  const isFirstMountRef = useRef(true);

  const loadData = useCallback(() => {
    setAreas(StorageService.getAreas(profileId));
    setTodos(StorageService.getTodos(profileId));
    setEvents(StorageService.getEvents(profileId));
  }, [profileId]);

  useEffect(() => {
    if (isFirstMountRef.current) {
      isFirstMountRef.current = false;
      return;
    }
    loadData();
  }, [loadData]);

  const handleAddTodo = (e: React.SubmitEvent<HTMLFormElement>) => {
    e.preventDefault();
    if (!draft.title.trim()) return;

    const areaIdToUse = areaForNew || 'default';
    const newTodo: TodoItem = {
      id: `t-${Date.now()}`,
      profileId,
      title: draft.title.trim(),
      areaId: areaIdToUse,
      priority: draft.priority,
      status: 'pendiente',
      completed: false,
      dueDate: draft.dueDate || undefined,
      createdAt: new Date().toISOString(),
    };

    if (StorageService.saveTodo(newTodo) === false) return;
    setDraft(d => ({ ...d, title: '', dueDate: '' }));
    sileo.success({ title: 'Tarea agregada exitosamente' });
    loadData();
  };

  const handleToggleTodo = (id: string) => {
    const target = todos.find(t => t.id === id);
    if (StorageService.toggleTodo(profileId, id) === false) return;
    if (target) {
      const willBeCompleted = target.status !== 'completada';
      sileo.info({ title: willBeCompleted ? 'Tarea completada' : 'Tarea reabierta' });
    }
    loadData();
  };

  const handleToggleStatus = (id: string) => {
    const target = todos.find(t => t.id === id);
    if (!target) return;
    const nextStatus: TaskStatus = target.status === 'en_progreso' ? 'pendiente' : 'en_progreso';
    if (StorageService.setTodoStatus(profileId, id, nextStatus) === false) return;
    sileo.info({ title: nextStatus === 'en_progreso' ? 'Tarea en progreso' : 'Tarea pendiente' });
    loadData();
  };

  const handleDeleteTodo = (id: string) => {
    const target = todos.find(t => t.id === id);
    confirmar(`¿Eliminar la tarea "${target?.title ?? ''}"? No se puede deshacer.`, () => {
      if (StorageService.deleteTodo(profileId, id) === false) return;
      sileo.success({ title: 'Tarea eliminada' });
      loadData();
    });
  };

  const handleSaveTodoEdit = (updated: TodoItem, options?: { keepOpen?: boolean }): boolean => {
    if (StorageService.saveTodo(updated) === false) return false;
    if (options?.keepOpen) {
      setEditingTodo(updated);
    } else {
      setEditingTodo(null);
      sileo.success({ title: 'Tarea actualizada' });
    }
    loadData();
    return true;
  };

  const handleSaveDueDate = (id: string, date: string) => {
    const target = todos.find(t => t.id === id);
    if (!target) return;
    if (
      StorageService.saveTodo({
        ...target,
        dueDate: date || undefined,
      }) === false
    ) {
      return;
    }
    setEditingDueDateId(null);
    loadData();
  };

  const handleSelectEnergy = (icon: string) => {
    if (StorageService.setTodayMood(profileId, todayStr, icon) === false) return;
    setEnergyLevel(icon);
  };

  const upcomingEvents = upcomingOccurrences(events, todayStr);

  const openAreaModal = (area: Area | null) => {
    setEditingArea(area);
    setNewAreaName(area?.name ?? '');
    setNewAreaColor(area?.color ?? COLOR_PALETTE[0]);
    setIsAreaModalOpen(true);
  };

  const handleSubmitArea = (e: React.SubmitEvent<HTMLFormElement>) => {
    e.preventDefault();
    if (!newAreaName.trim()) return;

    if (editingArea) {
      if (StorageService.saveArea({ ...editingArea, name: newAreaName.trim(), color: newAreaColor }) === false) return;
      sileo.success({ title: 'Área actualizada' });
    } else {
      if (
        StorageService.saveArea({
          id: `area-${Date.now()}`,
          profileId,
          name: newAreaName.trim(),
          color: newAreaColor,
          createdAt: new Date().toISOString(),
        }) === false
      ) {
        return;
      }
      sileo.success({ title: 'Área temática creada' });
    }
    setNewAreaName('');
    setIsAreaModalOpen(false);
    loadData();
  };

  // Siempre queda un área: las tareas necesitan una. Las del área borrada pasan a General o a la primera.
  const handleDeleteArea = () => {
    if (!editingArea || areas.length <= 1) return;
    const restantes = areas.filter(a => a.id !== editingArea.id);
    const destino = restantes.find(a => a.name.toLowerCase() === 'general') ?? restantes[0];
    const cantidad = todos.filter(t => t.areaId === editingArea.id).length;
    let aviso = '';
    if (cantidad === 1) {
      aviso = ` Su tarea pasa a "${destino.name}".`;
    } else if (cantidad > 1) {
      aviso = ` Sus ${cantidad} tareas pasan a "${destino.name}".`;
    }
    const area = editingArea;
    confirmar(`¿Eliminar el área "${area.name}"?${aviso}`, () => {
      if (StorageService.deleteArea(profileId, area.id) === false) return;
      setSelectedAreaId(actual => (actual === area.id ? 'todas' : actual));
      setDraft(d => (d.areaId === area.id ? { ...d, areaId: destino.id } : d));
      setIsAreaModalOpen(false);
      sileo.success({ title: 'Área eliminada' });
      loadData();
    });
  };

  const { isPinned, clearPinnedTarget } = useTargetLanding({
    view: 'todo',
    entityTypes: ['todo'],
    ready: true,
    exists: (jump) => StorageService.getTodos(profileId).some(t => t.id === jump.entityId),
    onBeforeLand: () => {
      setEditingTodo(null);
      setIsAreaModalOpen(false);
      setEditingDueDateId(null);
      setSelectedAreaId('todas');
      loadData();
    },
    containerRef,
  });

  // Filtrado
  const areaById = useMemo(() => new Map(areas.map(a => [a.id, a])), [areas]);
  const effectiveSelectedAreaId =
    selectedAreaId === 'todas' || areaById.has(selectedAreaId) ? selectedAreaId : 'todas';

  const areaFilteredTodos = todos.filter(t => {
    if (effectiveSelectedAreaId === 'todas') return true;
    return t.areaId === effectiveSelectedAreaId;
  });

  const filteredTodos = areaFilteredTodos.filter(t => {
    if (isPinned('todo', t.id)) return true;
    if (filterStatus === 'pendientes') return t.status === 'pendiente';
    if (filterStatus === 'en_progreso') return t.status === 'en_progreso';
    if (filterStatus === 'completadas') return t.status === 'completada';
    return true;
  });

  // Conteos
  const totalCompleted = areaFilteredTodos.filter(t => t.status === 'completada').length;
  const countPending = areaFilteredTodos.filter(t => t.status === 'pendiente').length;
  const countInProgress = areaFilteredTodos.filter(t => t.status === 'en_progreso').length;

  const activeArea = areaById.get(effectiveSelectedAreaId);
  const criticalList = criticalTodos(todos, 3);

  return (
    <div ref={containerRef} className={styles.todoContainer}>
      {/* 1. Cabecera Editorial Papercraft Stitch */}
      <section className={styles.stationeryBanner}>
        <div className={styles.bannerGrid}>
          {/* Columna Izquierda: Titular y Propósito */}
          <div className={styles.bannerMain}>
            <div className={styles.overlineRow}>
              <Papel as="span" forma="pieza" tinte={TINTE_DE_MODULO.todo} className={styles.weekTag}>
                Semana {isoWeekNumber(hoy)}
              </Papel>
            </div>

            <h1 className={styles.editorialH1}>
              to-do &amp; áreas integradas<span className={styles.purpleDot}>.</span>
            </h1>

            <p className={styles.editorialLead}>
              <span className={styles.leadItalic}>Ordena tu mente. Cuida tu energía.</span> Un espacio unificado donde convergen tus tareas diarias, tus sesiones agendadas y tus notas vivas organizadas por áreas de vida.
            </p>

            <div className={styles.metaRow}>
              <span className={styles.metaItem}>
                <Flag size={15} className={styles.iconAmber} aria-hidden="true" />
                <span>{criticalList.length} {criticalList.length === 1 ? 'prioridad capital' : 'prioridades capitales'}</span>
              </span>
              <span className={styles.bullet}>•</span>
              <span className={styles.metaItem}>
                <ShieldCheck size={15} className={styles.iconTeal} aria-hidden="true" />
                <span>{countPending} pendientes para hoy</span>
              </span>
              <span className={styles.bullet}>•</span>
              <span className={styles.metaItem}>
                <span className={styles.enfoqueLabel}>
                  Enfoque: {criticalList[0]?.title || (todos.length > 0 ? todos[0].title : 'Claridad y presencia')}
                </span>
              </span>
              <span className={styles.bullet}>•</span>
              <span className={styles.completionBadge}>
                {totalCompleted} de {areaFilteredTodos.length} completadas
              </span>
            </div>
          </div>

          {/* Columna Derecha: Post-it Manila con Chincheta Dorada */}
          <div className={styles.bannerPostItCol}>
            <div className={styles.pinnedPostIt}>
              {/* Golden pushpin */}
              <div className={styles.goldenPushpin} aria-hidden="true">
                <div className={styles.pushpinShine} />
              </div>

              <div className={styles.postItContent}>
                <p className={styles.postItScript}>
                  Disciplina hoy,<br />paz mañana.
                </p>
                <div className={styles.postItDivider} />
                <p className={styles.postItSub}>♡ todo en un solo lugar</p>
              </div>

            </div>
          </div>
        </div>
      </section>

      <TodoAreaTabs
        areas={areas}
        todos={todos}
        selectedAreaId={effectiveSelectedAreaId}
        activeArea={activeArea}
        filterStatus={filterStatus}
        counts={{
          all: areaFilteredTodos.length,
          pending: countPending,
          inProgress: countInProgress,
          done: totalCompleted,
        }}
        onSelectArea={(nextAreaId) => {
          clearPinnedTarget();
          setSelectedAreaId(nextAreaId);
        }}
        onOpenAreaModal={openAreaModal}
        onChangeFilter={(nextStatus) => {
          clearPinnedTarget();
          setFilterStatus(nextStatus);
        }}
      />

      {/* 3. Pliego de Contenido Integrado */}
      {activeArea && effectiveSelectedAreaId !== 'todas' ? (
        <AreaIntegratedWorkspace
          key={activeArea.id}
          area={activeArea}
          profileId={profileId}
          onDataChanged={loadData}
        />
      ) : (
        <div className={styles.workspaceGrid}>
          {/* Columna Principal / Izquierda (Tareas & Entrada Rápida) */}
          <div className={styles.leftColumn}>
            {/* 3.1 Entrada Rápida al Taller con Clip de Latón */}
            <Papel as="section" tinte={TINTE_DE_MODULO.todo} aria-label="Entrada rápida">
              <div className={styles.quickAddBody}>
                <div className={styles.quickAddHeader}>
                  <span className={styles.quickAddTitle}>
                    <Plus size={16} className={styles.iconPrimary} aria-hidden="true" />
                    Entrada rápida
                  </span>
                  <span className={styles.quickAddAreaPill}>
                    Área: {areas[0]?.name || 'General'}
                  </span>
                </div>

                <form onSubmit={handleAddTodo} className={styles.createForm}>
                  <input
                    type="text"
                    className={styles.inputTask}
                    placeholder="¿Qué tienes pendiente? (Ej. Revisar informe, enviar correo, preparar reunión)..."
                    aria-label="¿Qué tienes pendiente?"
                    value={draft.title}
                    onChange={e => setDraft(d => ({ ...d, title: e.target.value }))}
                  />

                  <div className={styles.createControls}>
                    <div className={styles.selectGroup}>
                      <select
                        className={styles.selectArea}
                        aria-label="Área de la tarea"
                        value={areaForNew}
                        onChange={e => setDraft(d => ({ ...d, areaId: e.target.value }))}
                      >
                        {areas.map(area => (
                          <option key={area.id} value={area.id}>
                            {area.name}
                          </option>
                        ))}
                      </select>

                      <select
                        className={styles.selectPriority}
                        aria-label="Prioridad de la tarea"
                        value={draft.priority}
                        onChange={e => setDraft(d => ({ ...d, priority: e.target.value as Priority }))}
                      >
                        <option value="alta">Prioridad: Alta</option>
                        <option value="media">Prioridad: Media</option>
                        <option value="baja">Prioridad: Baja</option>
                      </select>

                      <input
                        type="date"
                        className={styles.inputDate}
                        aria-label="Fecha de vencimiento"
                        value={draft.dueDate}
                        onChange={e => setDraft(d => ({ ...d, dueDate: e.target.value }))}
                      />
                    </div>

                    <button type="submit" className={styles.btnAdd}>
                      <Plus size={16} aria-hidden="true" />
                      <span>Añadir</span>
                    </button>
                  </div>
                </form>
              </div>
            </Papel>

            <TodoTopPriorities
              criticalList={criticalList}
              areaById={areaById}
              todayStr={todayStr}
              onToggleTodo={handleToggleTodo}
            />

            <TodoTaskList
              filteredTodos={filteredTodos}
              totalTodos={todos.length}
              filterStatus={filterStatus}
              areaById={areaById}
              todayStr={todayStr}
              editingDueDateId={editingDueDateId}
              onToggleTodo={handleToggleTodo}
              onToggleStatus={handleToggleStatus}
              onStartEditDueDate={setEditingDueDateId}
              onSaveDueDate={handleSaveDueDate}
              onCancelEditDueDate={() => setEditingDueDateId(null)}
              onEditTodo={setEditingTodo}
              onDeleteTodo={handleDeleteTodo}
            />
          </div>

          <TodoSidebar
            upcomingEvents={upcomingEvents}
            energyLevel={energyLevel}
            onSelectEnergy={handleSelectEnergy}
            onNavigateAgenda={() => onNavigate?.('agenda')}
          />
        </div>
      )}

      {/* 4. Footer Editorial de Privacidad */}
      <footer className={styles.editorialFooter}>
        <div className={styles.footerMeta}>
          <span className={styles.footerPill}>
            <span className={styles.footerGreenDot} />{' '}
            100% en tu navegador
          </span>
          <span className={styles.bullet}>·</span>
          <span>localStorage</span>
          <span className={styles.bullet}>·</span>
          <span>Datos particionados por perfil</span>
        </div>
      </footer>

      {editingTodo && (
        <TodoEditModal
          todo={editingTodo}
          areas={areas}
          profileId={profileId}
          hoy={hoy}
          onClose={() => setEditingTodo(null)}
          onSave={handleSaveTodoEdit}
          onPromoted={loadData}
          onNavigateToTarget={
            onNavigate && sessionNav
              ? (view, entityType, entityId) => {
                  sessionNav.setPendingJump({ targetView: view, entityType, entityId });
                  onNavigate(view);
                }
              : undefined
          }
        />
      )}

      {isAreaModalOpen && (
        <TodoAreaModal
          editingArea={editingArea}
          newAreaName={newAreaName}
          newAreaColor={newAreaColor}
          colorPalette={COLOR_PALETTE}
          canDelete={areas.length > 1}
          onChangeName={setNewAreaName}
          onChangeColor={setNewAreaColor}
          onClose={() => setIsAreaModalOpen(false)}
          onSubmit={handleSubmitArea}
          onDelete={handleDeleteArea}
        />
      )}
    </div>
  );
};
