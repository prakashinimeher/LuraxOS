import React, { useEffect, useState } from 'react';
import { ArrowRight, CheckCircle2, Plus, Trash2 } from 'lucide-react';

interface TaskItem {
  id: string;
  title: string;
  priority: 'low' | 'medium' | 'high';
  status: 'todo' | 'doing' | 'done';
  createdAt: number;
}

const STORAGE_KEY = 'lurax_kanban_tasks_v1';

const DEFAULT_TASKS: TaskItem[] = [
  {
    id: 't1',
    title: 'Explore Lurax Files & drag-and-drop import',
    priority: 'medium',
    status: 'todo',
    createdAt: Date.now(),
  },
  {
    id: 't2',
    title: 'Test live web search in Lurax Browser',
    priority: 'high',
    status: 'doing',
    createdAt: Date.now(),
  },
];

export default function TasksApp() {
  const [tasks, setTasks] = useState<TaskItem[]>(() => {
    try {
      const raw = localStorage.getItem(STORAGE_KEY);
      if (raw) return JSON.parse(raw) as TaskItem[];
    } catch {
      // ignore
    }
    return DEFAULT_TASKS;
  });
  const [title, setTitle] = useState('');
  const [priority, setPriority] = useState<'low' | 'medium' | 'high'>('medium');

  useEffect(() => {
    try {
      localStorage.setItem(STORAGE_KEY, JSON.stringify(tasks));
    } catch {
      // ignore
    }
  }, [tasks]);

  const addTask = (e: React.FormEvent) => {
    e.preventDefault();
    if (!title.trim()) return;
    setTasks((prev) => [
      {
        id: `task_${Date.now()}`,
        title: title.trim(),
        priority,
        status: 'todo',
        createdAt: Date.now(),
      },
      ...prev,
    ]);
    setTitle('');
  };

  const moveTask = (id: string, next: TaskItem['status']) => {
    setTasks((prev) => prev.map((t) => (t.id === id ? { ...t, status: next } : t)));
  };

  const removeTask = (id: string) => {
    setTasks((prev) => prev.filter((t) => t.id !== id));
  };

  const columns: { id: TaskItem['status']; label: string }[] = [
    { id: 'todo', label: 'To Do' },
    { id: 'doing', label: 'In Progress' },
    { id: 'done', label: 'Completed' },
  ];

  return (
    <div className="h-full flex flex-col bg-white dark:bg-slate-950 text-slate-900 dark:text-slate-100">
      <div className="px-4 py-3 border-b border-slate-200 dark:border-slate-800 flex flex-wrap items-center justify-between gap-2">
        <div className="flex items-center gap-2">
          <CheckCircle2 className="w-4 h-4 text-blue-500" />
          <h2 className="text-sm font-semibold">Lurax Tasks</h2>
        </div>

        <form onSubmit={addTask} className="flex flex-wrap items-center gap-1.5 flex-1 sm:flex-initial justify-end">
          <input
            type="text"
            value={title}
            onChange={(e) => setTitle(e.target.value)}
            placeholder="New task..."
            aria-label="New task title"
            className="w-full sm:w-52 px-3 py-1.5 rounded-lg text-xs bg-slate-100 dark:bg-slate-900 border border-slate-200 dark:border-slate-700"
          />
          <select
            aria-label="Task priority"
            value={priority}
            onChange={(e) => setPriority(e.target.value as 'low' | 'medium' | 'high')}
            className="px-2 py-1.5 rounded-lg text-xs bg-slate-100 dark:bg-slate-900 border border-slate-200 dark:border-slate-700"
          >
            <option value="low">Low</option>
            <option value="medium">Medium</option>
            <option value="high">High</option>
          </select>
          <button
            type="submit"
            className="inline-flex items-center gap-1 px-3 py-1.5 rounded-lg bg-blue-600 hover:bg-blue-500 text-white text-xs font-medium"
          >
            <Plus className="w-3.5 h-3.5" />
            Add
          </button>
        </form>
      </div>

      <div className="flex-1 overflow-auto p-4 grid grid-cols-1 md:grid-cols-3 gap-3">
        {columns.map((col) => {
          const items = tasks.filter((t) => t.status === col.id);
          return (
            <div
              key={col.id}
              className="rounded-xl border border-slate-200 dark:border-slate-800 bg-slate-50/70 dark:bg-slate-900/50 p-3 flex flex-col gap-2 min-h-[180px]"
            >
              <div className="flex items-center justify-between text-xs font-semibold">
                <span>{col.label}</span>
                <span className="text-slate-400 tabular-nums">{items.length}</span>
              </div>

              <div className="space-y-2 flex-1 overflow-y-auto">
                {items.map((item) => (
                  <div
                    key={item.id}
                    className="p-2.5 rounded-lg bg-white dark:bg-slate-950 border border-slate-200 dark:border-slate-800 space-y-2"
                  >
                    <div className="text-xs font-medium">{item.title}</div>
                    <div className="flex items-center justify-between text-[11px]">
                      <span
                        className={`capitalize font-medium ${
                          item.priority === 'high'
                            ? 'text-rose-500'
                            : item.priority === 'medium'
                            ? 'text-amber-500'
                            : 'text-slate-400'
                        }`}
                      >
                        {item.priority}
                      </span>
                      <div className="flex items-center gap-1">
                        {col.id !== 'done' && (
                          <button
                            type="button"
                            onClick={() =>
                              moveTask(item.id, col.id === 'todo' ? 'doing' : 'done')
                            }
                            className="inline-flex items-center gap-0.5 px-2 py-0.5 rounded bg-blue-600/10 text-blue-500 hover:bg-blue-600/20"
                          >
                            Next
                            <ArrowRight className="w-3 h-3" />
                          </button>
                        )}
                        <button
                          type="button"
                          aria-label={`Delete ${item.title}`}
                          onClick={() => removeTask(item.id)}
                          className="p-1 text-slate-400 hover:text-rose-500"
                        >
                          <Trash2 className="w-3.5 h-3.5" />
                        </button>
                      </div>
                    </div>
                  </div>
                ))}
              </div>
            </div>
          );
        })}
      </div>
    </div>
  );
}
