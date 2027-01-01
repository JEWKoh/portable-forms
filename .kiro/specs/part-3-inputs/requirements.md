# Part 3: All other inputs without files, requirements

Refers to `SPEC.md` (the scope of the Part, in the section "Part 3", and the error codes) and does not repeat it. Format of a requirement: WHEN or IF, THE system SHALL. Each F-ID has scenarios in `features/inputs-simple.feature` and `features/inputs-more.feature`, and tests in `design.md` section 5. The five inputs of Parts 1 and 2 stay as they are. Every input below is added to the table of inputs in core, so the rules are the same in the browser, on the server and in the JSON Schema.

Common to every input of this file:

- C1. A wrong value is refused with E_VALIDATION and a message under the field, in red on the fill page, in fixed sentences.
- C2. Text stays text: it is checked on the way in, stored unchanged and shown only as text (NF-SEC-11).
- C3. A question that is not required may stay empty. An empty value is not an answer and is not stored.

## Simple inputs (INP 01 to 07)

### F-INP-01: Phone
- R1. THE answer SHALL be an optional `+` and 7 to 15 digits (E.164). Spaces, hyphens, dots and brackets may be typed, and a value with other characters is refused.
- R2. THE question has a fixed most length that the editor shows, and it is not set by the designer.

### F-INP-02: Web address
- R1. THE answer SHALL use only `http` or `https` and have a domain. `javascript:`, `data:`, `file:` and any other scheme are refused.
- R2. THE address SHALL be shown as text on every screen, never as a link. It has a fixed most length that the editor shows.

### F-INP-03: Number with a unit
- R1. THE question MAY have a unit (such as SGD or %), a smallest, a largest and a number of decimals.
- R2. THE answer SHALL be a plain decimal: digits, one sign, one decimal separator. Letters and "1e5" are refused.
- R3. WHEN the browser language uses a comma or a dot as the separator THE fill page SHALL understand it. IF the text is doubtful, such as 1,234, THEN THE fill page SHALL ask which number is meant. The stored value always uses a dot.
- R4. A value outside the smallest and the largest, or with more decimals than allowed, SHALL be refused.

### F-INP-04: Yes/no
- R1. THE answer SHALL be one of the two values the input has. Any other value is refused.

### F-INP-05: Dropdown with search
- R1. THE question SHALL have at least two options, each with a text, like single choice. The answer SHALL be the value of one option.
- R2. THE fill page SHALL let the person search the options by typing, and everything works with the keyboard.

### F-INP-06: Star rating
- R1. THE question SHALL have 3 to 10 stars. The answer SHALL be a whole number from 1 to the number of stars.

### F-INP-07: "I agree"
- R1. THE box SHALL never be ticked in advance.
- R2. WHEN the question is required THE answer SHALL be ticked, and an unticked required box is refused.

## Other inputs (INP 08 to 14)

### F-INP-08: Slider
- R1. THE question SHALL have a smallest, a largest and a step. A number box sits beside the slider.
- R2. THE slider SHALL start empty. "Not answered" never looks like an answer until the person moves it or types a number.
- R3. THE answer SHALL be inside the limits and on a step from the smallest.

### F-INP-09: Range slider
- R1. As F-INP-08, with two values. The lower value SHALL NOT be above the upper one.

### F-INP-10: Date with calendar
- R1. THE answer SHALL be a real calendar day, also 29 February of a leap year, stored as YYYY-MM-DD. The question MAY have an earliest and a latest day.
- R2. THE date SHALL always be typeable beside the calendar.

### F-INP-11: Date range with calendar
- R1. THE answer SHALL be two days, each as F-INP-10. The end SHALL NOT be before the start. Earliest and latest apply to both.

### F-INP-12: Time
- R1. THE answer SHALL be a time from 00:00 to 23:59. The question MAY have an earliest and a latest time.

### F-INP-13: Date and time
- R1. THE answer SHALL be a day and a time with its time zone. The question MAY have an earliest and a latest moment.

### F-INP-14: Ranking
- R1. THE question SHALL have at least two options, each with a text. The answer SHALL hold every option exactly once, in the order the person chose.
- R2. THE person SHALL be able to rank by dragging and with buttons, and with the keyboard.

## Around the inputs

### F-SUG-01: The editor suggests a control
- R1. WHEN a single choice question has two options THE editor SHALL suggest yes/no, with few options single choice, and with many options a dropdown. The designer decides, and nothing changes without a tap.

### F-TYP-04: Type changes
- R1. THE table of type changes SHALL get these pairs: dropdown, single choice and yes/no into each other (yes/no needs exactly two options); email and phone into short text; number, slider and rating into each other; date into date and time.
- R2. A change that loses a setting SHALL say so first and wait for a confirmation (F-TYP-02). A limit the new type lacks is dropped after the notice, and Undo brings it back.

### F-LIM-07: The counter on the fill page
- R1. THE visible counter SHALL change at once on every key. It is not a live region.
- R2. A second element with the same sentence SHALL be a polite live region that follows the text after 800 ms without typing.
- R3. A question without a limit of its own SHALL show no hint.

### F-LIM-08: Limits of the new inputs
- R1. THE "Limits" section, the hint before typing, the refusal of limits nobody could meet and the drop on a type change SHALL work as in Part 2 for: number (smallest, largest, decimals), slider and range slider (smallest, largest, step), rating (3 to 10), date, date range and date and time (earliest, latest), time (earliest, latest), phone and web address (fixed most shown).

### F-ADD-03: Add question list
- R1. EVERY new input SHALL have a picture and one line of help in the list, a row of 44 px or more (T-ADD-002 covers all of them).

### F-OVW-01: Overview of the answers per question
- R1. THE Answers screen SHALL show, for each question, a short overview of its answers: a count per option for choices, yes/no, dropdown, rating and agree, a smallest, a largest and a mean for numbers, and a count of answers for the others.

### F-CND-08, F-HIS-07, F-IMP-05, F-CSV-02: The new inputs everywhere
- R1. Conditions SHALL work for every input that has options, yes/no, rating and agree, with the words of Part 1.
- R2. THE history SHALL name a changed limit of a new input in words, as in Part 2.
- R3. THE JSON file SHALL keep every new input and its limits, and refuse a wrong one with the place and the reason.
- R4. THE CSV file SHALL hold one cell per question. A list answer (range slider, date range, ranking) is joined with "; ". The guard of F-CSV-01 stays, so a negative number starts with a single quote in the file (D-30).

### F-ATK-01: Attack tests
- R1. T-SEC-010 (e2e, hostile text) and T-SEC-011 (API, wrong shapes) SHALL cover every new input: text such as `<script>`, `javascript:` and `{"$gt":""}`, an object or a number in place of a text, and `__proto__`.
