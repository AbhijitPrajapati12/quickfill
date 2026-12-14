interface Props {
  isFirst: boolean;
  isLast: boolean;
  onMoveUp: () => void;
  onMoveDown: () => void;
  onDelete: () => void;
}

/** The move up / move down / delete buttons at the end of every item row. */
export default function RowActions({ isFirst, isLast, onMoveUp, onMoveDown, onDelete }: Props) {
  return (
    <>
      <button title="Move up" disabled={isFirst} onClick={onMoveUp}>
        ↑
      </button>
      <button title="Move down" disabled={isLast} onClick={onMoveDown}>
        ↓
      </button>
      <button title="Delete" className="danger" onClick={onDelete}>
        ✕
      </button>
    </>
  );
}
