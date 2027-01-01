import { useMemo, useState } from 'react';
import { IoFilterOutline, IoCloseOutline } from 'react-icons/io5';
import type { EventFilters } from '../services/ticketmaster';
import { useGenres, type GenreItem } from '../hooks/useGenres';

interface FilterProps {
  onClick: () => void;
  onApply: (filters: EventFilters) => void;
  isOpen?: boolean;
}

export function Filter({
  onClick,
  onApply,
  isOpen = false,
}: FilterProps) {
  // Load music genres from the backend (Ticketmaster-backed with fallback)
  const { genres } = useGenres();

  // Prepend the search-only "All genres" option
  const genreOptions: readonly GenreItem[] = useMemo(
    () => [{ value: '', label: 'All genres' }, ...genres],
    [genres],
  );

  // Toggle for the nested genre dropdown
  const [isGenreOpen, setIsGenreOpen] = useState(false);

  // Local filter field states
  const [city, setCity] = useState('');
  const [startDate, setStartDate] = useState('');
  const [endDate, setEndDate] = useState('');
  const [genre, setGenre] = useState('');

  // Validate date range, apply trimmed filters, and close the dialog
  const handleApply = () => {
    if (startDate && endDate && startDate > endDate) {
      return;
    }

    setIsGenreOpen(false);
    onApply({
      city: city.trim(),
      startDate,
      endDate,
      genre,
    });
    onClick();
  };

  // Reset all filter fields and notify the parent immediately
  const handleClear = () => {
    setCity('');
    setStartDate('');
    setEndDate('');
    setGenre('');
    setIsGenreOpen(false);

    onApply({
      city: '',
      startDate: '',
      endDate: '',
      genre: '',
    });
  };

  return (
    <div className="relative inline-flex items-start shrink-0">
      {/* Toggle button for the filters popover */}
      <button
        type="button"
        onClick={onClick}
        aria-expanded={isOpen}
        aria-label="Toggle search filters"
        className={`
          min-h-8 rounded-lg p-3 font-mono text-base text-white transition-colors
          flex items-center gap-2 cursor-pointer shrink-0
          focus:outline-1 focus:outline-line
          ${
            isOpen
              ? 'bg-brand/40'
              : 'bg-surface/50 hover:bg-gray-500/10'
          }
        `}
      >
        <IoFilterOutline
          className={`w-5 h-5 transition-colors ${
            isOpen ? 'text-white' : 'text-brand'
          }`}
        />
        <span>Filters</span>
      </button>

      {/* Filters dialog */}
      {isOpen && (
        <div
          role="dialog"
          aria-label="Search filters"
          className="
            absolute left-full top-0 ml-2 z-50
            w-64 p-4 rounded-lg bg-black/95 backdrop-blur-md
            outline-1 outline-line shadow-2xl
            flex flex-col gap-3
          "
        >
          {/* Dialog header */}
          <div className="flex items-center justify-between border-b border-line pb-2">
            <span className="font-mono text-sm text-white">
              Filters
            </span>

            <button
              type="button"
              onClick={() => {
                setIsGenreOpen(false);
                onClick();
              }}
              aria-label="Close filters"
              className="
                text-brand hover:text-white transition-colors
                cursor-pointer flex items-center justify-center p-1 z-10
              "
            >
              <IoCloseOutline className="w-5 h-5" />
            </button>
          </div>

          {/* City filter input */}
          <label className="flex flex-col gap-1 text-xs text-gray-400 font-mono">
            City
            <input
              type="text"
              value={city}
              onChange={(e) => setCity(e.target.value)}
              placeholder="e.g. Monterrey"
              className="
                w-full text-white font-mono text-sm placeholder:text-gray-600 placeholder:font-sans bg-surface/50 
                hover:bg-gray-500/10 min-h-8 rounded-lg p-2.5 focus:outline-1 focus:outline-line caret-brand
              "
            />
          </label>

          {/* Start date filter input */}
          <div className="flex flex-col gap-1 text-xs text-gray-400 font-mono">
            <label htmlFor="start-date">Start date</label>

            <div className="relative">
              <input
                id="start-date"
                type="date"
                value={startDate}
                max={endDate || undefined}
                onChange={(e) => setStartDate(e.target.value)}
                className="
                  w-full text-white font-mono text-sm bg-black/95 hover:bg-gray-500/10 min-h-8 rounded-lg p-2.5
                  outline-1 outline-line focus:outline-1 focus:outline-brand caret-brand cursor-pointer [color-scheme:dark]
                "
              />
            </div>
          </div>

          {/* End date filter input */}
          <div className="flex flex-col gap-1 text-xs text-gray-400 font-mono">
            <label htmlFor="end-date">End date</label>

            <div className="relative">
              <input
                id="end-date"
                type="date"
                value={endDate}
                min={startDate || undefined}
                onChange={(e) => setEndDate(e.target.value)}
                className="
                  w-full text-white font-mono text-sm bg-black/95 hover:bg-gray-500/10 min-h-8 rounded-lg p-2.5
                  outline-1 outline-line focus:outline-1 focus:outline-brand caret-brand cursor-pointer [color-scheme:dark]
                "
              />
            </div>
          </div>

          {/* Genre submenu */}
          <div className="relative">
            <button
              type="button"
              onClick={() => setIsGenreOpen(!isGenreOpen)}
              aria-expanded={isGenreOpen}
              className="
                w-full flex items-center justify-between text-xs text-gray-400 font-mono bg-surface/50 
                hover:bg-gray-500/10 min-h-8 rounded-lg p-2.5 cursor-pointer transition-colors
              "
            >
              <span>Genre</span>

              <span className="flex items-center gap-2">
                <span className="text-white">
                  {genreOptions.find(
                    (option) => option.value === genre
                  )?.label ?? 'All genres'}
                </span>
                <span className="text-brand text-base">›</span>
              </span>
            </button>

            {/* Dropdown list of Ticketmaster-backed genre options */}
            {isGenreOpen && (
              <div
                className="
                  absolute left-full top-0 ml-2 z-[60] w-52 max-h-72 overflow-y-auto rounded-lg 
                  bg-black/95 backdrop-blur-md outline-1 outline-line shadow-2xl p-2 flex flex-col gap-1
                "
              >
                {genreOptions.map((option) => (
                  <button
                    key={option.value || 'all'}
                    type="button"
                    onClick={() => {
                      setGenre(option.value);
                      setIsGenreOpen(false);
                    }}
                    className={`
                      w-full text-left rounded-md p-2 text-xs font-mono transition-colors cursor-pointer
                      ${
                        genre === option.value
                          ? 'bg-brand/40 text-white'
                          : 'text-gray-400 hover:bg-gray-500/20 hover:text-white'
                      }
                    `}
                  >
                    {option.label}
                  </button>
                ))}
              </div>
            )}
          </div>

          {/* Clear and apply action buttons */}
          <div className="flex gap-2 pt-1">
            <button
              type="button"
              onClick={handleClear}
              className=" flex-1 rounded-lg p-2 font-mono text-xs text-gray-400 hover:text-white bg-surface/50 cursor-pointer "
            >
              Clear
            </button>

            <button
              type="button"
              onClick={handleApply}
              disabled={!!startDate && !!endDate && startDate > endDate}
              className="
                flex-1 rounded-lg p-2 font-mono text-xs text-white bg-brand hover:bg-brand-hover
                transition-colors disabled:opacity-40 disabled:cursor-not-allowed cursor-pointer
              "
            >
              Apply
            </button>
          </div>
        </div>
      )}
    </div>
  );
}
