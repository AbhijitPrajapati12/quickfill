import type { Item } from "../../api";
import { SearchIcon } from "../../components/icons";
import { kindOf } from "../../lib/items";
import { FILTERS, type Filter } from "./useItemFilter";

interface Props {
  items: Item[];
  query: string;
  onQuery: (query: string) => void;
  filter: Filter;
  onFilter: (filter: Filter) => void;
  onAdd: () => void;
}

/** Search box with the Add button, and the filter chips (with counts) below it. */
export default function ItemsToolbar({ items, query, onQuery, filter, onFilter, onAdd }: Props) {
  return (
    <div className="toolbar">
      <div className="search-row">
        <div className="search">
          <SearchIcon />
          <input
            type="text"
            value={query}
            placeholder="Search by label, short code or text"
            spellCheck={false}
            onChange={(e) => onQuery(e.target.value)}
            onKeyDown={(e) => e.key === "Escape" && onQuery("")}
          />
          {query && (
            <button className="search-clear" title="Clear search" onClick={() => onQuery("")}>
              ✕
            </button>
          )}
        </div>
        <button className="primary add-button" onClick={onAdd}>
          + Add
        </button>
      </div>
      <div className="chips" role="group" aria-label="Filter by type">
        {FILTERS.map((f) => {
          const count = f.id === "all" ? items.length : items.filter((i) => kindOf(i) === f.id).length;
          return (
            <button key={f.id} className={filter === f.id ? "chip active" : "chip"} onClick={() => onFilter(f.id)}>
              {f.label}
              <span className="chip-count">{count}</span>
            </button>
          );
        })}
      </div>
    </div>
  );
}
