@part3 @area-inp
Feature: More inputs: slider, range slider, dates, time, ranking, overview

  @F-INP-08 @T-SLD-001
  Scenario: A slider starts empty and has a number box
    Given a published slider question from 0 to 10 with step 1
    When a person opens the link
    Then the slider shows no value and the number box is empty
    And "not answered" does not look like an answer
    When the person moves the slider to 7
    Then the number box reads 7

  @F-INP-08 @T-SLD-001
  Scenario Outline: The slider rule
    Given a slider from 0 to 10 with step 2
    When a person answers "<value>"
    Then the answer is <result>

    Examples:
      | value | result                |
      | 4     | accepted              |
      | 5     | refused, off the step |
      | 12    | refused, above largest |
      | -2    | refused, below smallest |

  @F-INP-08 @T-LIM-010
  Scenario Outline: The slider limits are refused in the editor when nobody could meet them
    Given a slider question
    When the designer sets smallest <min>, largest <max> and step <step>
    Then the setting is <result>

    Examples:
      | min | max | step | result                                        |
      | 0   | 10  | 2    | saved                                         |
      | 10  | 0   | 1    | refused, the smallest is above the largest    |
      | 0   | 10  | 0    | refused, the step must be above 0             |
      | 0   | 10  | 3    | refused, the largest is not on a step         |

  @F-INP-09 @T-RSL-001
  Scenario Outline: The range slider rule
    Given a range slider from 0 to 100 with step 5
    When a person answers "<low>" and "<high>"
    Then the answer is <result>

    Examples:
      | low | high | result                       |
      | 10  | 40   | accepted                     |
      | 40  | 10   | refused, lower above upper   |
      | 10  | 42   | refused, off the step        |
      | 10  |      | refused, one value missing   |

  @F-INP-09 @T-RSL-001
  Scenario: The range slider starts empty and has two number boxes
    Given a published range slider question
    When a person opens the link
    Then both ends show no value and both number boxes are empty

  @F-INP-10 @T-DAT-001
  Scenario Outline: The date rule
    Given a published date question
    When a person types "<typed>" beside the calendar
    Then the answer is <result>

    Examples:
      | typed      | result                  |
      | 2024-02-29 | stored as 2024-02-29    |
      | 2023-02-29 | refused, not a real day |
      | 2024-13-01 | refused, not a real day |
      | 2024-1-5   | refused, not YYYY-MM-DD |

  @F-INP-10 @T-DAT-001
  Scenario: The calendar and the typed date are one answer
    Given a published date question
    When a person picks a day in the calendar
    Then the typed box shows it
    When the person then types another day
    Then the calendar marks that day
    And everything works with the keyboard

  @F-INP-10 @T-DAT-001
  Scenario: Earliest and latest
    Given a date question with earliest 2024-01-01 and latest 2024-12-31
    When a person answers "2025-01-01"
    Then the answer is refused with a red message under the field, and the calendar shows no day outside the limits

  @F-INP-11 @T-DRA-001
  Scenario Outline: The date range rule
    Given a published date range question
    When a person answers start "<start>" and end "<end>"
    Then the answer is <result>

    Examples:
      | start      | end        | result                   |
      | 2024-03-01 | 2024-03-05 | accepted                 |
      | 2024-03-01 | 2024-03-01 | accepted                 |
      | 2024-03-05 | 2024-03-01 | refused, end before start |
      | 2024-03-01 |            | refused, end missing     |

  @F-INP-12 @T-TIM-001
  Scenario Outline: The time rule
    Given a published time question
    When a person answers "<typed>"
    Then the answer is <result>

    Examples:
      | typed | result   |
      | 00:00 | accepted |
      | 23:59 | accepted |
      | 24:00 | refused  |
      | 12:60 | refused  |
      | 9:5   | refused  |

  @F-INP-12 @T-TIM-001
  Scenario: Earliest and latest time
    Given a time question with earliest 09:00 and latest 17:00
    When a person answers "18:00"
    Then the answer is refused with a red message

  @F-INP-13 @T-DTM-001
  Scenario Outline: The date and time rule
    Given a published date and time question
    When a person answers "<typed>"
    Then the answer is <result>

    Examples:
      | typed                  | result                      |
      | 2024-02-29T10:30+08:00 | accepted                    |
      | 2024-03-01T10:30Z      | accepted                    |
      | 2024-03-01T10:30       | refused, no time zone       |
      | 2023-02-29T10:30Z      | refused, not a real day     |

  @F-INP-13 @T-DTM-001
  Scenario: The fill page offers the time zone of the person and shows it
    Given a published date and time question
    When a person picks a day and a time
    Then the time zone of the browser is shown beside the answer and is stored with it

  @F-INP-14 @T-RNK-001
  Scenario Outline: The ranking rule
    Given a ranking question with the options A, B and C
    When a person sends "<order>"
    Then the answer is <result>

    Examples:
      | order | result                        |
      | C,A,B | accepted                      |
      | A,B   | refused, an option is missing |
      | A,A,B | refused, an option twice      |
      | A,B,D | refused, no such option       |

  @F-INP-14 @T-RNK-001
  Scenario: Ranking by buttons and by dragging
    Given a ranking question with the options A, B and C
    When a person taps "Move down" on A
    Then the order is B, A, C
    When the person drags C above B
    Then the order is C, B, A
    And every move works with the keyboard and is announced

  @F-INP-14 @T-RNK-001
  Scenario: A ranking needs two options with a text
    Given a ranking question with one option
    Then the editor refuses to publish and says why

  @F-TYP-04 @T-TYP-007
  Scenario Outline: The type changes of the other inputs
    Given a question of type "<from>"
    When the designer changes its type to "<to>"
    Then the change is <result>

    Examples:
      | from   | to       | result                   |
      | slider | number   | allowed                  |
      | number | slider   | allowed                  |
      | slider | rating   | allowed                  |
      | date   | datetime | allowed                  |
      | datetime | date   | refused                  |
      | slider | rangeSlider | refused               |

  @F-LIM-08 @T-LIM-010
  Scenario: Earliest and latest are said before typing
    Given a date question with earliest 2024-01-01 and latest 2024-12-31
    Then the hint reads "Between 2024-01-01 and 2024-12-31"

  @F-ADD-03 @T-ADD-004
  Scenario: The other inputs have a picture and a line in the Add question list
    Given the Add question list is open
    Then the rows for slider, range slider, date, date range, time, date and time and ranking have a picture, a name and a line

  @F-OVW-01 @T-OVW-001
  Scenario: An overview of the answers per question
    Given a form with a dropdown, a rating, a number and a date, and 4 answers
    When the designer opens the answers
    Then each question shows a short overview above the list
    And the dropdown and the rating show a count per value
    And the number shows the smallest, the largest and the mean
    And the date shows the number of answers

  @F-CND-08 @F-HIS-07 @F-IMP-05 @F-CSV-02 @T-CND-012 @T-HIS-012 @T-IMP-008 @T-CSV-007
  Scenario: The other inputs join conditions, history, the JSON file and the CSV
    Given a form with each of the other inputs
    Then the history names a changed limit in words
    And the JSON file keeps every input and its limits and refuses a wrong one with place and reason
    And the CSV joins the two values of a range with "; " and holds the ranking in order

  @F-ATK-01 @T-SEC-010
  Scenario: Hostile text in every other input stays text
    Given text such as "<script>" and "javascript:" in each label, help text, and option of the other inputs
    When it is typed, published, filled and exported
    Then it is shown only as text and stored unchanged

  @F-ATK-01 @T-SEC-011
  Scenario: Wrong shapes are refused for every other input
    Given a published form with each of the other inputs
    When an object, a number or a list of objects is sent in place of a value, or a key such as "__proto__"
    Then the server refuses it with a 4xx and stores nothing

  @F-INP-08 @F-INP-14 @T-A11Y-001
  Scenario: Every new control passes axe and works with the keyboard
    Given a form with each of the 20 inputs
    When the fill page and the editor are scanned in Chromium at phone and desktop size
    Then axe finds no violation
    And every control can be reached and used with the keyboard

  @F-INP-08 @T-SLD-002
  Scenario: A slider is one line with one thumb, and a press or a drag sets it
    Given a published slider question from 0 to 10 with step 2
    When a person opens the link
    Then the slider is one line with a hollow thumb and a dash above it, and the words "Tap the circle for 0" under it
    When the person presses the line near 7, or drags along it with a mouse or a finger
    Then the number box reads 6 or 8, a number on a step, and the thumb is filled
    And a finger that scrolls the page sets nothing

  @F-INP-09 @T-RSL-002
  Scenario: A range slider is one line with two thumbs
    Given a published range slider question from 10 to 60 with step 5
    When a person opens the link
    Then there is one line with two hollow thumbs and a dash above each, and the words "Tap a circle for 0 to 100" under it
    When the person presses or drags the line
    Then the nearer thumb moves in steps of 5 and the thumbs never cross
    And the number boxes "From" and "To" show the same values

  @F-INP-08 @F-LIM-01 @T-SLD-002
  Scenario: The settings of a slider are open when the question is opened
    Given a slider question in the editor
    When the designer opens the question
    Then "Smallest number", "Largest number" and "Step" are shown without opening "Limits"

  @F-INP-10 @T-LOK-002
  Scenario: The calendar lies over the page and closes on a press outside it
    Given a published form with a date question above a short text question
    When a person presses the calendar button inside the date field
    Then the calendar opens over the page and the short text question does not move
    When the person presses outside the calendar
    Then the calendar closes

  @F-INP-09 @T-RSL-003
  Scenario: The numbers travel with the thumbs and never cover each other
    Given a published range slider from 0 to 2,000,000 with step 1,000, on a screen 320 px wide
    When the person types 500,000 in "From" and 1,500,000 in "To"
    Then the numbers above the thumbs read "500K" and "1.5M" and stand above their thumbs
    And the form does not become taller
    When the two values are equal, or both at an end of the line
    Then the two numbers stand side by side, inside the line, and do not cover each other

  @F-INP-08 @T-SLD-004
  Scenario: A person who means 0 can answer 0
    Given a published slider from 0 to 100 that is not answered
    Then a dash stands above the thumb and not a number
    When the person taps the circle, or presses Space on it
    Then the answer is 0, the number 0 stands above the thumb, and the words under the line are gone
    And after sending, the response holds 0

  @F-INP-09 @T-RSL-004
  Scenario: The ends of a range slider are an answer after one tap
    Given a published range slider from 0 to 100 that is not answered
    Then a dash stands above each thumb
    When the person taps one of the circles
    Then the answer is 0 to 100

  @F-INP-08 @T-SLD-005
  Scenario: Both ends of the scale can be read by everybody
    Given a published slider from -5 to 40 and a published range slider from 0 to 2,000,000
    Then "-5" and "40" stand under the ends of the first line, and "0" and "2M" under the ends of the second

  @F-FIL-07 @T-LOK-004
  Scenario: Long options do not touch each other
    Given a published choice question with an option of more than 30 letters
    Then the options stand one under the other with 8 px between them
