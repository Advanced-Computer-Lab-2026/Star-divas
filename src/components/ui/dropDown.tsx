"use client";

import React, {
    useState,
    useRef,
    useEffect,
    useId,
} from "react";
import { TextField } from "./textField";

export interface DropDownOption {
    label: string;
    value: string | number;
    disabled?: boolean;
}

export interface DropDownProps {
    /** Allow typing a search directly in the dropdown trigger. */
    searchable?: boolean;
    /** Values to place first, in this order, before alphabetically sorted options. */
    pinnedValues?: Array<string | number>;
    /**
     * Optional label displayed above the dropdown.
     */
    label?: string;

    /**
     * Placeholder displayed when no value is selected.
     */
    placeholder?: string;

    /**
     * Array of selectable options or strings.
     */
    options?: Array<DropDownOption | string>;

    /**
     * Alternatively pass <option> elements as children.
     */
    children?: React.ReactNode;

    /**
     * Currently selected value (controlled).
     */
    value?: string | number;

    /**
     * Initial selected value (uncontrolled).
     */
    defaultValue?: string | number;

    /**
     * Change callback triggered on selection.
     */
    onChange?: (event: { target: { value: string; name?: string } }) => void;

    /**
     * Optional form field name.
     */
    name?: string;

    /**
     * Optional helper text displayed underneath the dropdown.
     */
    helperText?: string;

    /**
     * Optional error message.
     */
    error?: string;

    /**
     * Disabled state.
     */
    disabled?: boolean;

    /**
     * Additional CSS class names for the trigger wrapper.
     */
    className?: string;

    /**
     * Optional ID.
     */
    id?: string;
}

function ChevronDownIcon({ className = "w-4 h-4" }: { className?: string }) {
    return (
        <svg
            className={className}
            viewBox="0 0 16 16"
            fill="none"
            stroke="currentColor"
            strokeWidth="1.8"
            strokeLinecap="round"
            strokeLinejoin="round"
            aria-hidden="true"
        >
            <path d="M4 6l4 4 4-4" />
        </svg>
    );
}

function CheckmarkIcon({ className = "w-4 h-4" }: { className?: string }) {
    return (
        <svg
            className={className}
            viewBox="0 0 16 16"
            fill="none"
            stroke="currentColor"
            strokeWidth="2.2"
            strokeLinecap="round"
            strokeLinejoin="round"
            aria-hidden="true"
        >
            <polyline points="3.5 8.5 6.5 11.5 12.5 4.5" />
        </svg>
    );
}

/**
 * Normalizes options from either the `options` array or `<option>` children.
 */
function normalizeOptions(
    options?: Array<DropDownOption | string>,
    children?: React.ReactNode
): DropDownOption[] {
    if (options && options.length > 0) {
        return options.map((opt) => {
            if (typeof opt === "string") {
                return { label: opt, value: opt };
            }
            return opt;
        });
    }

    const childOptions: DropDownOption[] = [];
    React.Children.forEach(children, (child) => {
        if (React.isValidElement(child) && child.type === "option") {
            const props = child.props as {
                value?: string | number;
                children?: React.ReactNode;
                disabled?: boolean;
            };
            const val = props.value ?? String(props.children ?? "");
            const lbl = String(props.children ?? val);
            childOptions.push({
                label: lbl,
                value: val,
                disabled: props.disabled,
            });
        }
    });

    return childOptions;
}

/**
 * Apple HIG Pop-Up / Dropdown Menu:
 * - Trigger: inset soft gray field (`rounded-[10px]`, 44px height) transitioning to crisp white + `#007AFF` focus ring
 * - Floating Menu Panel: Functional Layer Liquid Glass (`.apple-glass-popover`, `rounded-[12px]`, `backdrop-filter: blur(28px) saturate(190%)`)
 * - Full keyboard navigation (Enter, Space, Escape, Arrow keys) and outside clicks
 */
export default function DropDown({
    label,
    placeholder = "Select an option",
    options,
    children,
    value,
    defaultValue,
    onChange,
    name,
    helperText,
    error,
    disabled = false,
    className = "",
    id,
    searchable = false,
    pinnedValues = [],
}: DropDownProps) {
    const generatedId = useId();
    const dropdownId = id ?? generatedId;

    const parsedOptions = normalizeOptions(options, children).slice().sort((a, b) => {
        const aPinned = pinnedValues.findIndex(value => String(value) === String(a.value));
        const bPinned = pinnedValues.findIndex(value => String(value) === String(b.value));
        if (aPinned >= 0 || bPinned >= 0) {
            if (aPinned < 0) return 1;
            if (bPinned < 0) return -1;
            return aPinned - bPinned;
        }
        if (String(a.value) === "") return String(b.value) === "" ? 0 : -1;
        if (String(b.value) === "") return 1;
        return a.label.localeCompare(b.label, "en", { sensitivity: "base", numeric: true });
    });

    const isControlled = value !== undefined;
    const [uncontrolledValue, setUncontrolledValue] = useState<string | number>(
        defaultValue ?? ""
    );

    const currentValue = isControlled ? (value ?? "") : uncontrolledValue;

    const [isOpen, setIsOpen] = useState(false);
    const [search, setSearch] = useState("");
    const visibleOptions = parsedOptions.filter(opt =>
        !searchable || opt.label.toLocaleLowerCase().includes(search.trim().toLocaleLowerCase())
    );
    const [highlightedIndex, setHighlightedIndex] = useState<number>(-1);
    const activeOptionId = isOpen && highlightedIndex >= 0 && highlightedIndex < visibleOptions.length
        ? `${dropdownId}-option-${highlightedIndex}`
        : undefined;

    const containerRef = useRef<HTMLDivElement>(null);
    const triggerRef = useRef<HTMLButtonElement>(null);
    const listRef = useRef<HTMLUListElement>(null);
    const searchRef = useRef<HTMLInputElement>(null);

    useEffect(() => {
        if (isOpen && searchable) searchRef.current?.focus();
    }, [isOpen, searchable]);

    useEffect(() => {
        if (isOpen && highlightedIndex >= 0) {
            listRef.current?.children[highlightedIndex]?.scrollIntoView({ block: "nearest" });
        }
    }, [isOpen, highlightedIndex]);

    function toggleOpen() {
        setSearch("");
        setHighlightedIndex(-1);
        setIsOpen(prev => !prev);
    }

    function closeList(returnFocus: boolean) {
        setIsOpen(false);
        setSearch("");
        setHighlightedIndex(-1);
        if (returnFocus) triggerRef.current?.focus();
    }

    const selectedOption = parsedOptions.find(
        (opt) => String(opt.value) === String(currentValue)
    );

    // Close on outside click
    useEffect(() => {
        if (!isOpen) return;

        function handleClickOutside(event: MouseEvent) {
            if (
                containerRef.current &&
                !containerRef.current.contains(event.target as Node)
            ) {
                setIsOpen(false);
                setSearch("");
            }
        }

        document.addEventListener("mousedown", handleClickOutside);
        return () => {
            document.removeEventListener("mousedown", handleClickOutside);
        };
    }, [isOpen]);

    const selectOption = (opt: DropDownOption) => {
        if (opt.disabled) return;

        if (!isControlled) {
            setUncontrolledValue(opt.value);
        }

        onChange?.({
            target: {
                value: String(opt.value),
                name,
            },
        });

        closeList(true);
    };

    // Keyboard navigation
    const handleKeyDown = (e: React.KeyboardEvent<HTMLButtonElement | HTMLInputElement>) => {
        if (disabled || e.currentTarget.matches(":disabled")) return;
        const fromSearch = e.currentTarget === searchRef.current;

        if (e.key === "Enter" || (e.key === " " && !fromSearch)) {
            e.preventDefault();
            if (isOpen && highlightedIndex >= 0 && highlightedIndex < visibleOptions.length) {
                selectOption(visibleOptions[highlightedIndex]);
            } else if (fromSearch) {
                if (!isOpen) toggleOpen();
                return;
            } else {
                toggleOpen();
                setHighlightedIndex(
                    parsedOptions.findIndex((opt) => String(opt.value) === String(currentValue))
                );
            }
        } else if (e.key === "ArrowDown") {
            e.preventDefault();
            if (!isOpen) {
                setSearch("");
                setIsOpen(true);
                setHighlightedIndex(0);
            } else {
                setHighlightedIndex((prev) =>
                    prev < visibleOptions.length - 1 ? prev + 1 : 0
                );
            }
        } else if (e.key === "ArrowUp") {
            e.preventDefault();
            if (!isOpen) {
                setSearch("");
                setIsOpen(true);
                setHighlightedIndex(parsedOptions.length - 1);
            } else {
                setHighlightedIndex((prev) =>
                    prev > 0 ? prev - 1 : visibleOptions.length - 1
                );
            }
        } else if (e.key === "Escape" && isOpen) {
            e.preventDefault();
            closeList(true);
        } else if (e.key === "Tab" && isOpen) {
            closeList(false);
        }
    };

    return (
        <div ref={containerRef} className="relative flex min-w-0 flex-col w-full text-left">
            {label ? (
                <label
                    id={`${dropdownId}-label`}
                    htmlFor={`${dropdownId}-trigger`}
                    onClick={() => triggerRef.current?.focus()}
                    className="mb-1.5 text-sm font-medium tracking-[-0.008em] text-ink select-none cursor-pointer"
                >
                    {label}
                </label>
            ) : null}

            {/* Hidden input for standard form submission */}
            {name ? (
                <input type="hidden" name={name} value={String(currentValue)} />
            ) : null}

            {/* Main Trigger Button */}
            <button
                ref={triggerRef}
                id={`${dropdownId}-trigger`}
                type="button"
                role="combobox"
                aria-haspopup="listbox"
                aria-expanded={isOpen}
                aria-controls={`${dropdownId}-list`}
                aria-activedescendant={!searchable && activeOptionId ? activeOptionId : undefined}
                aria-labelledby={label ? `${dropdownId}-label` : undefined}
                aria-invalid={error ? true : undefined}
                aria-describedby={error || helperText ? `${dropdownId}-message` : undefined}
                disabled={disabled}
                onClick={toggleOpen}
                onKeyDown={handleKeyDown}
                className={`
          w-full h-11 px-3.5
          flex items-center justify-between
          text-sm text-left tracking-[-0.008em]
          rounded-md border cursor-pointer
          transition-[background-color,border-color,box-shadow] duration-[var(--motion-fast)] ease-[var(--motion-ease)]
          hover:bg-surface-soft/75 focus:outline-none
          disabled:bg-surface-soft disabled:text-muted disabled:opacity-70 disabled:cursor-not-allowed
          ${
              error
                  ? "border-error-border bg-error-surface/40 focus-visible:ring-[3px] focus-visible:ring-[rgba(215,0,21,0.22)]"
                  : isOpen
                  ? "border-primary bg-canvas ring-[3px] ring-[rgba(0,122,255,0.35)]"
                  : "border-[rgba(60,60,67,0.24)] bg-[#F7F7FA] focus-visible:bg-canvas focus-visible:border-primary focus-visible:ring-[3px] focus-visible:ring-[rgba(0,122,255,0.35)]"
          }
          ${className}
        `.trim().replace(/\s+/g, " ")}
            >
                <span
                    className={`truncate ${
                        selectedOption ? "text-ink font-normal" : "text-muted"
                    }`}
                >
                    {selectedOption ? selectedOption.label : placeholder}
                </span>

                <span
                    className={`ml-2 inline-flex text-muted transition-transform duration-[var(--motion-standard)] ease-[var(--motion-ease)] ${
                        isOpen ? "rotate-180 text-primary" : "rotate-0"
                    }`}
                >
                    <ChevronDownIcon className="w-4 h-4" />
                </span>
            </button>

            {/* Translucent Liquid Glass Floating Menu Panel */}
            <div
                inert={!isOpen}
                className={`
          absolute left-0 right-0 top-[calc(100%+6px)] z-50
          transition-all duration-[var(--motion-standard)] ease-[var(--motion-ease)] origin-top
          ${
              isOpen
                  ? "opacity-100 scale-100 translate-y-0 pointer-events-auto visible"
                  : "opacity-0 scale-[0.98] -translate-y-1 pointer-events-none invisible"
          }
        `}
            >
                <div className="apple-glass-popover w-full overflow-hidden rounded-lg">
                    {searchable ? (
                        <div className="border-b border-hairline p-2">
                            <TextField
                                ref={searchRef}
                                id={`${dropdownId}-search`}
                                type="text"
                                role="combobox"
                                aria-label={`Search ${label ?? "options"}`}
                                aria-expanded={isOpen}
                                aria-controls={`${dropdownId}-list`}
                                aria-autocomplete="list"
                                aria-activedescendant={activeOptionId}
                                autoComplete="off"
                                placeholder="Search…"
                                value={search}
                                onChange={event => {
                                    setSearch(event.target.value);
                                    setHighlightedIndex(event.target.value.trim() ? 0 : -1);
                                }}
                                onKeyDown={handleKeyDown}
                                onBlur={event => {
                                    if (!containerRef.current?.contains(event.relatedTarget as Node)) {
                                        setIsOpen(false);
                                        setSearch("");
                                    }
                                }}
                            />
                        </div>
                    ) : null}
                    <ul
                        ref={listRef}
                        id={`${dropdownId}-list`}
                        role="listbox"
                        tabIndex={-1}
                        aria-labelledby={label ? `${dropdownId}-label` : undefined}
                        className="w-full max-h-60 overflow-y-auto p-1 focus:outline-none"
                    >
                        {visibleOptions.length === 0 ? (
                            <li role="option" aria-disabled="true" aria-selected="false" className="px-3.5 py-2.5 text-sm text-muted select-none">
                                {search.trim() ? "No matches" : "No options available"}
                            </li>
                        ) : (
                            visibleOptions.map((opt, idx) => {
                                const isSelected = String(opt.value) === String(currentValue);
                                const isHighlighted = idx === highlightedIndex;

                                return (
                                    <li
                                        key={String(opt.value)}
                                        id={`${dropdownId}-option-${idx}`}
                                        role="option"
                                        aria-selected={isSelected}
                                        aria-disabled={opt.disabled}
                                        onMouseDown={event => { if (searchable) event.preventDefault(); }}
                                        onClick={() => selectOption(opt)}
                                        className={`
                    relative flex items-center justify-between
                    min-h-11 rounded-sm px-3 py-2 text-sm tracking-[-0.008em]
                    cursor-pointer select-none
                    transition-colors duration-[var(--motion-fast)] ease-[var(--motion-ease)]
                    ${
                        opt.disabled
                            ? "text-border-strong cursor-not-allowed bg-transparent"
                            : isSelected
                            ? "bg-[#007AFF]/10 text-[#0055B3] font-medium"
                            : isHighlighted
                            ? "bg-[#767680]/12 text-ink"
                            : "text-ink hover:bg-[#767680]/8 active:bg-[#767680]/14"
                    }
                  `}
                                    >
                                        <span className="truncate">{opt.label}</span>

                                        {isSelected ? (
                                            <CheckmarkIcon className="w-3.5 h-3.5 text-primary ml-2 shrink-0" />
                                        ) : null}
                                    </li>
                                );
                            })
                        )}
                    </ul>
                </div>
            </div>

            {error ? (
                <p id={`${dropdownId}-message`} className="mt-1.5 text-caption font-medium text-error">{error}</p>
            ) : helperText ? (
                <p id={`${dropdownId}-message`} className="mt-1.5 text-caption text-muted">{helperText}</p>
            ) : null}
        </div>
    );
}

export { DropDown };
