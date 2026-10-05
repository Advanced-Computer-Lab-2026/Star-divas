"use client";

import React, {
    useState,
    useRef,
    useEffect,
    useId,
} from "react";

export interface DropDownOption {
    label: string;
    value: string | number;
    disabled?: boolean;
}

export interface DropDownProps {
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
            strokeWidth="2"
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
            strokeWidth="2"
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
 * Custom Animated Dropdown Component conforming to docs/DESIGN.md & textField.tsx:
 * - Fluid animation on open/close (smooth fade and gentle slide)
 * - Anti-jitter hover states using `bg-surface-soft` (#f8fafc) and smooth transitions
 * - Background: `bg-canvas` (#ffffff), Text: `text-ink` (#181d26)
 * - 1px hairline border: `border-hairline` (#dddddd), 6px radius: `rounded-sm`
 * - Focus state: `focus:border-info-border focus:ring-1 focus:ring-info-border` (#458fff)
 * - Supports keyboard navigation (Enter, Space, Escape, Arrow keys) and outside clicks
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
}: DropDownProps) {
    const generatedId = useId();
    const dropdownId = id ?? (label ? label.toLowerCase().replace(/\s+/g, "-") : generatedId);

    const parsedOptions = normalizeOptions(options, children);

    const isControlled = value !== undefined;
    const [uncontrolledValue, setUncontrolledValue] = useState<string | number>(
        defaultValue ?? ""
    );

    const currentValue = isControlled ? (value ?? "") : uncontrolledValue;

    const [isOpen, setIsOpen] = useState(false);
    const [highlightedIndex, setHighlightedIndex] = useState<number>(-1);

    const containerRef = useRef<HTMLDivElement>(null);
    const triggerRef = useRef<HTMLButtonElement>(null);
    const listRef = useRef<HTMLUListElement>(null);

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

        setIsOpen(false);
        triggerRef.current?.focus();
    };

    // Keyboard navigation
    const handleKeyDown = (e: React.KeyboardEvent<HTMLButtonElement>) => {
        if (disabled) return;

        if (e.key === "Enter" || e.key === " ") {
            e.preventDefault();
            if (isOpen && highlightedIndex >= 0 && highlightedIndex < parsedOptions.length) {
                selectOption(parsedOptions[highlightedIndex]);
            } else {
                setIsOpen((prev) => !prev);
                setHighlightedIndex(
                    parsedOptions.findIndex((opt) => String(opt.value) === String(currentValue))
                );
            }
        } else if (e.key === "ArrowDown") {
            e.preventDefault();
            if (!isOpen) {
                setIsOpen(true);
                setHighlightedIndex(0);
            } else {
                setHighlightedIndex((prev) =>
                    prev < parsedOptions.length - 1 ? prev + 1 : 0
                );
            }
        } else if (e.key === "ArrowUp") {
            e.preventDefault();
            if (!isOpen) {
                setIsOpen(true);
                setHighlightedIndex(parsedOptions.length - 1);
            } else {
                setHighlightedIndex((prev) =>
                    prev > 0 ? prev - 1 : parsedOptions.length - 1
                );
            }
        } else if (e.key === "Escape" && isOpen) {
            e.preventDefault();
            setIsOpen(false);
        } else if (e.key === "Tab" && isOpen) {
            setIsOpen(false);
        }
    };

    return (
        <div ref={containerRef} className="relative flex flex-col w-full text-left">
            {label ? (
                <label
                    id={`${dropdownId}-label`}
                    htmlFor={`${dropdownId}-trigger`}
                    onClick={() => triggerRef.current?.focus()}
                    className="mb-1.5 text-xs font-medium text-ink select-none cursor-pointer"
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
                aria-labelledby={label ? `${dropdownId}-label` : undefined}
                disabled={disabled}
                onClick={() => setIsOpen((prev) => !prev)}
                onKeyDown={handleKeyDown}
                className={`
          w-full h-11 px-4
          flex items-center justify-between
          bg-canvas text-sm text-left
          rounded-sm border
          transition-all duration-150 ease-out
          focus:outline-none
          disabled:bg-surface-soft disabled:text-muted disabled:cursor-not-allowed
          ${
              error
                  ? "border-signature-coral focus:border-signature-coral focus:ring-1 focus:ring-signature-coral"
                  : isOpen
                  ? "border-info-border ring-1 ring-info-border"
                  : "border-hairline hover:border-border-strong focus:border-info-border focus:ring-1 focus:ring-info-border"
          }
          ${className}
        `.trim().replace(/\s+/g, " ")}
            >
                <span
                    className={`truncate ${
                        selectedOption ? "text-ink font-normal" : "text-muted/60"
                    }`}
                >
                    {selectedOption ? selectedOption.label : placeholder}
                </span>

                <div
                    className={`ml-2 text-muted transition-transform duration-200 ease-out ${
                        isOpen ? "rotate-180 text-ink" : "rotate-0"
                    }`}
                >
                    <ChevronDownIcon className="w-4 h-4" />
                </div>
            </button>

            {/* Smooth Animated Options Dropdown Panel */}
            <div
                className={`
          absolute left-0 right-0 top-[calc(100%+6px)] z-50
          transition-all duration-200 ease-out origin-top
          ${
              isOpen
                  ? "opacity-100 scale-y-100 translate-y-0 pointer-events-auto visible"
                  : "opacity-0 scale-y-95 -translate-y-1 pointer-events-none invisible"
          }
        `}
            >
                <ul
                    ref={listRef}
                    id={`${dropdownId}-list`}
                    role="listbox"
                    tabIndex={-1}
                    className="
            w-full max-h-60 overflow-y-auto
            bg-canvas border border-hairline rounded-sm
            shadow-sm py-1
            focus:outline-none
          "
                >
                    {parsedOptions.length === 0 ? (
                        <li className="px-4 py-2.5 text-sm text-muted/60 italic select-none">
                            No options available
                        </li>
                    ) : (
                        parsedOptions.map((opt, idx) => {
                            const isSelected = String(opt.value) === String(currentValue);
                            const isHighlighted = idx === highlightedIndex;

                            return (
                                <li
                                    key={String(opt.value)}
                                    role="option"
                                    aria-selected={isSelected}
                                    aria-disabled={opt.disabled}
                                    onMouseEnter={() => setHighlightedIndex(idx)}
                                    onClick={() => selectOption(opt)}
                                    className={`
                    relative flex items-center justify-between
                    px-4 py-2.5 text-sm
                    cursor-pointer select-none
                    transition-colors duration-150 ease-out
                    ${
                        opt.disabled
                            ? "text-muted/40 cursor-not-allowed bg-transparent"
                            : isSelected
                            ? "bg-surface-strong text-ink font-medium"
                            : isHighlighted
                            ? "bg-surface-strong/70 text-ink"
                            : "text-ink hover:bg-surface-strong/70"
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

            {error ? (
                <p className="mt-1 text-xs text-signature-coral">{error}</p>
            ) : helperText ? (
                <p className="mt-1 text-xs text-muted">{helperText}</p>
            ) : null}
        </div>
    );
}

export { DropDown };
