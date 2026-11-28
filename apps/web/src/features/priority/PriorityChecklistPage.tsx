import { useLayoutEffect, useRef, useState } from 'react';
import type { DragEvent } from 'react';
import { ArrowLeft, GripVertical } from 'lucide-react';
import { Link } from 'react-router';
import { catalogAreaReturnPath } from '../../content/playground-areas';
import {
  checkLabels,
  clearChecklist,
  initialOrder,
  loadChecklist,
  saveChecklist,
  type CheckId,
} from './priority-checklist';
import '../../styles/forms.css';
import '../../styles/priority.css';

type Direction = 'up' | 'down';
const dragType = 'application/x-playground-priority';
const moveControlId = (id: CheckId, direction: Direction) => `priority-${id}-${direction}`;

export function PriorityChecklistPage() {
  const [board, setBoard] = useState(loadChecklist);
  const [dropTarget, setDropTarget] = useState<CheckId | null>(null);
  const dragSource = useRef<CheckId | null>(null);
  const focusAfterMove = useRef<string | null>(null);

  useLayoutEffect(() => {
    if (focusAfterMove.current) {
      document.getElementById(focusAfterMove.current)?.focus();
      focusAfterMove.current = null;
    }
  }, [board]);

  function clearDrag() {
    dragSource.current = null;
    setDropTarget(null);
  }

  function move(id: CheckId, destination: number, direction: Direction) {
    const from = board.order.indexOf(id);
    if (from < 0 || from === destination || destination < 0 || destination >= board.order.length) {
      return;
    }
    clearDrag();
    const order = [...board.order];
    order.splice(from, 1);
    order.splice(destination, 0, id);
    let message = `${checkLabels[id]} moved to position ${destination + 1} of ${order.length}.`;
    try {
      saveChecklist(order);
    } catch {
      message += ' The order could not be saved in this tab.';
    }
    focusAfterMove.current = moveControlId(id, direction);
    setBoard({ order, message });
  }

  function startDrag(event: DragEvent, id: CheckId) {
    event.dataTransfer.setData(dragType, id);
    event.dataTransfer.effectAllowed = 'move';
    dragSource.current = id;
    setDropTarget(null);
    setBoard((current) => ({ ...current, message: `Dragging ${checkLabels[id]}.` }));
  }

  function previewDrop(event: DragEvent, id: CheckId) {
    if (
      !dragSource.current ||
      dragSource.current === id ||
      !event.dataTransfer.types.includes(dragType)
    ) {
      return;
    }
    event.preventDefault();
    event.dataTransfer.dropEffect = 'move';
    setDropTarget(id);
  }

  function cancelDrag() {
    if (!dragSource.current) return;
    clearDrag();
    setBoard((current) => ({ ...current, message: 'Drag canceled. Order unchanged.' }));
  }

  function drop(event: DragEvent, target: CheckId, position: number) {
    const source = dragSource.current;
    if (!source || event.dataTransfer.getData(dragType) !== source) return;
    event.preventDefault();
    if (source === target) cancelDrag();
    else move(source, position, 'up');
  }

  function reset() {
    clearDrag();
    let message = 'Default order restored.';
    try {
      clearChecklist();
    } catch {
      message += ' The saved order could not be cleared and may return on reload.';
    }
    focusAfterMove.current = moveControlId(initialOrder[0], 'down');
    setBoard({ order: initialOrder, message });
  }

  return (
    <section className="form-exercise" aria-labelledby="page-heading">
      <Link className="text-link" to={catalogAreaReturnPath('interactive')}>
        <ArrowLeft size={16} aria-hidden="true" />
        Back to the playground
      </Link>
      <header className="exercise-header">
        <h1 id="page-heading" tabIndex={-1}>
          Priority checklist
        </h1>
        <p>Put the synthetic QA checks in priority order.</p>
        <p className="local-state-note">
          Drag a check onto another to take its position, or use Move up and Move down. Your order
          saves in this tab.
        </p>
      </header>
      <section className="signup-result priority-panel" aria-labelledby="priority-list-heading">
        <h2 id="priority-list-heading">QA checks</h2>
        <ol className="priority-list" aria-labelledby="priority-list-heading">
          {board.order.map((id, index) => (
            <li
              key={id}
              className={dropTarget === id ? 'priority-drop-target' : undefined}
              onDragOver={(event) => previewDrop(event, id)}
              onDragLeave={(event) => {
                if (
                  event.relatedTarget instanceof Node &&
                  event.currentTarget.contains(event.relatedTarget)
                )
                  return;
                setDropTarget((target) => (target === id ? null : target));
              }}
              onDrop={(event) => drop(event, id, index)}
            >
              <div className="priority-row">
                <span
                  className="priority-handle"
                  draggable
                  title={`Drag ${checkLabels[id]}`}
                  onDragStart={(event) => startDrag(event, id)}
                  onDragEnd={cancelDrag}
                >
                  <GripVertical size={22} aria-hidden="true" />
                </span>
                <strong>{checkLabels[id]}</strong>
                <div className="priority-moves">
                  {(['up', 'down'] as const).map((direction) => (
                    <button
                      key={direction}
                      id={moveControlId(id, direction)}
                      className="button button-secondary"
                      type="button"
                      aria-label={`Move ${direction} — ${checkLabels[id]}`}
                      aria-disabled={
                        direction === 'up' ? index === 0 : index === board.order.length - 1
                      }
                      onClick={() => move(id, index + (direction === 'up' ? -1 : 1), direction)}
                    >
                      Move {direction}
                    </button>
                  ))}
                </div>
              </div>
            </li>
          ))}
        </ol>
        <p role="status" className="priority-status">
          {board.message}
        </p>
        <button className="button button-primary" type="button" onClick={reset}>
          Reset exercise
        </button>
      </section>
    </section>
  );
}
