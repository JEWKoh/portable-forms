# Part 3: All other inputs without files, requirements

Refers to `SPEC.md` (the scope of the Part, in the section "Part 3", and the error codes) and does not repeat it. Format of a requirement: WHEN or IF, THE system SHALL. Each F-ID has scenarios in `features/inputs-simple.feature`, `features/inputs-more.feature` and `features/inputs-address.feature`, and tests in `design.md` section 5. The five inputs of Parts 1 and 2 stay as they are. Every input below is added to the table of inputs in core, so the rules are the same in the browser, on the server and in the JSON Schema.

Common to every input of this file:

- C1. A wrong value is refused with E_VALIDATION and a message under the field, in red on the fill page, in fixed sentences.
- C2. Text stays text: it is checked on the way in, stored unchanged and shown only as text (NF-SEC-11).
- C3. A question that is not required may stay empty. An empty value is not an answer and is not stored.

## Simple inputs (INP 01 to 07)

### F-INP-01: Phone
- R1. THE answer SHALL be one text in international form: a `+` and 7 to 15 digits (E.164), for example `+6561234567`. A `+` is required in the stored value. Spaces, hyphens, dots and brackets may be typed and are not stored. The country field and the length check are in F-INP-15 (D-51 changes the rule of D-45 and D-47 that the `+` was optional).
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

## Phone with a country and address (INP 15, 16)

### F-INP-15: Phone with a country
- R1. THE fill page SHALL show a country field before the number field. The country field SHALL work like the dropdown with search of F-INP-05 and find a country by its name, its short name (ISO) and its calling code, for example "Singapore (+65)". It SHALL show no flags.
- R2. THE designer MAY set a start country in the editor. It is stored in the optional question field `country` (allowed on a phone only), and Singapore is used when it is missing. The format number stays 3.
- R3. THE number field SHALL take the number with its area code and no separate area field. Spaces, hyphens, dots and brackets may be typed, and nothing SHALL be reformatted while typing.
- R4. WHEN the typed or pasted number starts with `+` or holds a country code THE country field SHALL change to that country. WHEN several countries share the code (such as +1) and the chosen country is one of them and the number fits it, THE chosen country SHALL stay.
- R5. THE check SHALL use the possible lengths of the chosen country from libphonenumber-js with its `min` metadata. IF the number does not fit THEN THE message under the field SHALL say "Enter a number like 8123 4567" with an example number of that country, and "Enter a valid phone number here" when the country has no example.
- R6. THE system SHALL NOT check that the number is in use or belongs to anyone.
- R7. THE answer SHALL be stored as one text in international form. The JSON Schema and `openapi.yaml` carry `^\+[0-9]{7,15}$`. The server SHALL run the same core code as the page. The country is not stored, so the server checks the number against the countries of its calling code (D-51).
- R8. THE country field SHALL have `autocomplete="tel-country-code"` and the number field `tel-national`, and the number field SHALL open a telephone keyboard (`inputMode="tel"`). THE phone SHALL be one row: the calling code, then the number. WHEN the country search is open THE country field SHALL take the whole row. Keyboard and screen reader SHALL work as for the dropdown.
- R9. THE responses, the JSON file and the CSV SHALL show the international form. The CSV guard of F-CSV-01 stays, so the cell starts with a single quote.

### F-INP-16: Address
- R1. THE address SHALL show a searchable "Country" field first, the same field as F-INP-15. It SHALL start with the Start country of the question (the optional question field `country`, allowed on phone and address, Singapore when missing). The old field `addressKind` SHALL still be accepted, SHALL do nothing and SHALL NOT be written again (D-52).
- R2. FOR Singapore THE parts SHALL be "Block or house number and street" (lines, required), "Unit number" (optional), "Building name" (optional) and "Postal code" (6 digits, spaces ignored, required). FOR another country THE parts SHALL be "Address" (one box of up to 5 lines, required, with the help "as you would write it on an envelope") and "Postal code" (optional). WHEN the country changes THE typed lines and postal code SHALL stay, and the unit and the building SHALL come back when Singapore is chosen again and SHALL NOT be sent for another country.
- R3. THE question SHALL be one question with one label, and its parts SHALL be a group of fields (`fieldset` and `legend`) each with a visible label. Each error SHALL stand under its own field.
- R4. WHEN the question is required THE system SHALL need every part that the country needs. WHEN it is not required THE answer SHALL be no answer or complete. Only the start country with nothing else typed is no answer.
- R5. THE answer SHALL be one object with the fixed names `country` (2 capital letters, such as SG), `lines`, `unit`, `building` and `postalCode`. Empty parts are left out. A name outside these five is refused. The JSON Schema says the same, with a fixed most for each part, counted in code points as in Part 2: street 200, unit 20, building 100, postal code of Singapore exactly 6 digits, address of another country 500 with at most 5 lines, postal code of another country 20 (letters, digits, spaces and hyphens). The type of an answer becomes `string`, a list of `string` or this object.
- R6. THE responses screen SHALL show the parts as text, one part to a line. THE CSV file SHALL have one column for each part, named with the data name, a dot and the part, such as `home_address.postalCode`.
- R7. A condition on an address SHALL only be able to ask "is given". The overview SHALL count the answers and never list an address.
- R8. THE type of an address question MAY only change to the message box, and the notice SHALL say that the parts become one text.
- R9. THE page SHALL NOT search for an address, call another service or say that an address was verified.
- R10. Autocomplete tokens: Singapore `address-line1`, `address-line2` and `postal-code` (the building name has none); every address `country` on the country field, and another country `street-address` and `postal-code`. The postal code of Singapore SHALL open a numeric keyboard. The parts SHALL stand one under the other at every width.

## Other inputs (INP 08 to 14)

### F-INP-08: Slider
- R1. THE question SHALL have a smallest, a largest and a step. The number stands in a box above the thumb and travels with it. A tap on the box opens it for typing, and from 10,000 on it is short (10K, 1.5M) until it is opened.
- R2. THE slider SHALL start empty. Before an answer a dash SHALL stand in place of the number, the thumb SHALL be hollow, and a line under the track SHALL say how to answer with the value where the thumb stands. One tap on the thumb or the Space key SHALL set that value, also when it is 0 (T-SLD-004, T-RSL-004). A screen reader hears "Not answered". Both ends of the scale SHALL stand under the line for everybody (T-SLD-005). The step is for a screen reader only, an x with a name clears the answer, and dots show the steps when there are 12 or fewer.
- R3. THE answer SHALL be inside the limits and on a step from the smallest.

### F-INP-09: Range slider
- R1. As F-INP-08, with two values, named "From" and "To". "From" SHALL NOT be above "To", and the two boxes SHALL NOT cover each other.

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

## One look for all inputs (D-68)

- R1. A mistake SHALL have 5 to 12 words, say what to do, have no full stop, and stand in one small line on the right under its field. The field SHALL have a thin red edge (T-LOK-003).
- R2. An option of a choice SHALL be a card that is pressed as a whole. The chosen one SHALL be blue with a thicker edge and a filled mark. A group SHALL have no frame.
- R3. The calendar button SHALL stand inside the date field. The calendar SHALL lie over the page, move nothing, and close on a press outside it (T-LOK-002). The start and the end of a date range SHALL stand side by side where both fit, and one under the other at 320 px.
- R4. A phone SHALL be one row: the calling code, then the number. The open country search SHALL take the whole row (T-LOK-001). An address SHALL keep its parts one under the other.
- R5. A dropdown SHALL have an arrow inside its box. A ranking SHALL have quiet rows with arrows and no boxes.
- R6. Corners SHALL be 6 px for small marks, 10 px for fields, cards and buttons, and 14 px for what lies over the page. They SHALL be the variables `--corner-s`, `--corner` and `--corner-l` in `packages/web/src/styles.css`.
- R7. The number of a slider and the two numbers of a range slider SHALL stand above their thumbs and travel with them (T-RSL-003, T-SLD-003).

## Around the inputs

### F-SUG-01: The editor suggests a control
- R1. WHEN a single choice question has two options THE editor SHALL suggest yes/no, with few options single choice, and with many options a dropdown. The designer decides, and nothing changes without a tap.

### F-TYP-04: Type changes
- R1. THE table of type changes SHALL get these pairs: dropdown, single choice and yes/no into each other (yes/no needs exactly two options); email and phone into short text (a phone also drops its start country, with a notice); an address into the message box (the parts become one text, with a notice); number, slider and rating into each other; date into date and time.
- R2. A change that loses a setting SHALL say so first and wait for a confirmation (F-TYP-02). A limit the new type lacks is dropped after the notice, and Undo brings it back.

### F-LIM-07: The counter on the fill page
- R1. THE visible counter SHALL change at once on every key. It is not a live region.
- R2. A second element with the same sentence SHALL be a polite live region that follows the text after 800 ms without typing.
- R3. A question without a limit of its own SHALL show no hint.

### F-LIM-08: Limits of the new inputs
- R1. THE "Limits" section, the hint before typing, the refusal of limits nobody could meet and the drop on a type change SHALL work as in Part 2 for: number (smallest, largest, decimals), slider and range slider (smallest, largest, step), rating (3 to 10), date, date range and date and time (earliest, latest), time (earliest, latest), phone and web address (fixed most shown), phone (start country), address (start country, fixed most of each part shown).

### F-ADD-03: Add question list
- R1. EVERY new input SHALL have a picture and one line of help in the list, a row of 44 px or more (T-ADD-002 covers all of them). The phone row reads "Phone" with the line "With country code", the address row "Address" with the line "With country".

### F-OVW-01: Overview of the answers per question
- R1. THE Answers screen SHALL show, for each question, a short overview of its answers: a count per option for choices, yes/no, dropdown, rating and agree, a smallest, a largest and a mean for numbers, and a count of answers for the others. Phone and address show the count only.

### F-QST-09: Mistakes show when a field is left
- R1. WHEN the designer leaves a field of an open question THE editor SHALL check it. A mistake SHALL show under the field, in one small line on the right, with the thin red edge and the sentence Publish uses. This holds for the text of the question and for each option of every input that has options.
- R2. THE editor SHALL mark only fields that were left. A question that was just added SHALL show no red while no field was left.
- R3. WHILE a person types in a field for the first time THE editor SHALL mark nothing. A mistake that is shown SHALL go as soon as the field is right.
- R4. "Back to the list" SHALL NOT leave a question while its text is missing, an option is empty, a choice has fewer than 2 options with a text, or a limit is refused. It SHALL show every mistake of the question and move the focus to the first. "Delete question" SHALL always work, and Undo SHALL bring the question back. WHEN another question is chosen in the list on a wide screen THE row of the unfinished one SHALL show what is missing.
- R5. THE draft SHALL be saved with the mistakes. Publish SHALL check everything and go to the first mistake.
- R6. WHICH fields were left SHALL be a state of the screen. It SHALL NOT be stored in the form and SHALL be gone after a reload. A removed option or question SHALL leave no message, and Undo and redo SHALL show the right state.
- R7. A message that appears SHALL NOT make a press miss: a mouse click or a tap on "Add option", "Remove", "Back to the list" or another field right after leaving a field SHALL hit. Switching to another window or tab SHALL NOT count as leaving. A screen reader SHALL hear the message once, and the focus SHALL NOT move.

### F-CND-08, F-HIS-07, F-IMP-05, F-CSV-02: The new inputs everywhere
- R1. Conditions SHALL work for every input that has options, yes/no, rating and agree, with the words of Part 1.
- R2. THE history SHALL name a changed limit of a new input in words, as in Part 2.
- R3. THE JSON file SHALL keep every new input and its limits, and refuse a wrong one with the place and the reason.
- R4. THE CSV file SHALL hold one cell per question, and one column per part for an address (F-INP-16 R6). A list answer (range slider, date range, ranking) is joined with "; ". The guard of F-CSV-01 stays, so a negative number starts with a single quote in the file (D-30).

### F-ATK-01: Attack tests
- R1. T-SEC-010 (e2e, hostile text) and T-SEC-011 (API, wrong shapes) SHALL cover every new input: text such as `<script>`, `javascript:` and `{"$gt":""}`, an object or a number in place of a text, and `__proto__`. For an address the tests SHALL send an object, a list and a very long text in every part, and an unknown part name.
