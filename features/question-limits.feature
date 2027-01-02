@part2 @area-lim
Feature: Add question list and limits per question

  @F-ADD-01 @T-ADD-001
  Scenario: The Add question list shows picture, name and help
    Given the designer has a form open in the editor
    When the designer chooses "Add question"
    Then a list of five rows is shown
    And each row has a picture of the control, a name and one line of help
    And each row is at least 44 px high and can be tapped as a whole
    When the designer taps the row "Single choice"
    Then a single choice question is added

  @F-ADD-01
  Scenario Outline: The words of the rows
    Given the Add question list is open
    Then the row "<name>" says "<help>"

    Examples:
      | name            | help                                       |
      | Short text      | One line, such as a name                   |
      | Message box     | Several lines of text                      |
      | Email           | Checks that it looks like an email address |
      | Single choice   | People pick one answer                     |
      | Multiple choice | People pick one or more answers            |

  @F-ADD-02 @T-ADD-002
  Scenario: Every input has a picture and a help line
    Given the inputs that core knows
    Then each of them has a name, a picture and a help line in the table of inputs

  @F-ADD-01 @T-ADD-003
  Scenario: The list passes the accessibility check
    Given the Add question list is open
    Then the axe check finds no violation

  @F-ADD-01 @T-ADD-004
  Scenario: The rows can be chosen with the keyboard
    Given the Add question list is open
    Then the rows can be reached and chosen with the keyboard

  @F-LIM-01 @T-LIM-005
  Scenario: The Limits section is closed at first
    Given a short text question is open in the editor
    Then the section "Limits" is closed
    When the designer opens it
    Then it shows "Fewest characters" and "Most characters"
    And it says "Without a number, answers may have up to 500 characters."

  @F-LIM-01 @T-LIM-001
  Scenario Outline: The most is capped by the type
    Given a "<type>" question
    When the designer sets the most to <most>
    Then the question <result>

    Examples:
      | type      | most | result                            |
      | shortText | 500  | keeps the limit                   |
      | shortText | 501  | is refused with code "E_VALIDATION" |
      | longText  | 5000 | keeps the limit                   |
      | longText  | 5001 | is refused with code "E_VALIDATION" |

  @F-LIM-01 @F-LIM-04 @T-LIM-001
  Scenario: The fewest and the most characters are set
    Given a short text question
    When the designer sets at least 3 and at most 100 characters
    Then the question keeps both numbers

  @F-LIM-01 @T-LIM-001
  Scenario: An empty field means no limit
    Given a short text question with at most 100 characters
    When the designer empties the field "Most characters"
    Then the question has no limit and the most is 500 again

  @F-LIM-01 @F-LIM-03 @T-LIM-001
  Scenario Outline: Other inputs have no character limits
    Given a "<type>" question
    When a form with "minLength" 1 on it is saved
    Then the request is refused with code "E_VALIDATION"

    Examples:
      | type       |
      | email      |
      | radio      |
      | checkboxes |

  @F-LIM-04 @T-LIM-005
  Scenario Outline: The editor refuses limits nobody could meet
    Given a short text question
    When the designer sets at least <min> and at most <max> characters
    Then the field says "<sentence>"
    And nothing is saved

    Examples:
      | min | max | sentence                                  |
      | 10  | 5   | The fewest cannot be above the most.      |
      | 600 |     | The fewest cannot be above 500.           |
      |     | 600 | The most cannot be above 500.             |
      |     | 0   | The most must be at least 1.              |

  @F-LIM-04 @T-LIM-005
  Scenario Outline: Limits on choices are refused when nobody could meet them
    Given a multiple choice question with 4 options
    When the designer sets at least <min> and at most <max>
    Then the field says "<sentence>"
    And nothing is saved

    Examples:
      | min | max | sentence                                                 |
      | 5   |     | The fewest cannot be above the number of options (4).    |
      |     | 0   | The most must be at least 1.                             |
      | 3   | 2   | The fewest cannot be above the most.                     |

  @F-LIM-02 @T-LIM-003
  Scenario: The fill page says the limit before typing
    Given a published form with a short text "Name" with at most 100 characters
    When a person opens the link
    Then the text "At most 100 characters" stands with the question before anything is typed

  @F-LIM-02 @T-LIM-003
  Scenario Outline: The hint follows the limits
    Given a published short text with at least <min> and at most <max> characters
    Then the hint reads "<hint>"

    Examples:
      | min | max | hint                           |
      | 3   |     | At least 3 characters          |
      |     | 100 | At most 100 characters         |
      | 3   | 100 | Between 3 and 100 characters   |

  @F-LIM-02 @T-LIM-003
  Scenario: A counter runs while typing
    Given a published short text with at most 100 characters
    When a person types 12 characters
    Then the visible counter reads "12 of 100 characters" at once
    And the visible counter is not a live region
    And a second element, hidden from the eye, is a polite live region
    And that element reads "12 of 100 characters" only after 800 ms without typing

  @F-LIM-02 @T-LIM-003
  Scenario: Typed and pasted text is never cut
    Given a published short text with at most 10 characters
    When a person pastes 12 characters
    Then all 12 characters stay in the field
    And the mistake says "Your answer is 2 characters too long"

  @F-LIM-02 @T-LIM-002
  Scenario Outline: The mistake says by how much
    Given a published short text with at least 3 and at most 10 characters
    When a person sends <length> characters
    Then the mistake says "<sentence>"

    Examples:
      | length | sentence                   |
      | 1      | Your answer is 2 characters too short   |
      | 2      | Your answer is 1 character too short    |
      | 11     | Your answer is 1 character too long       |
      | 12     | Your answer is 2 characters too long      |

  @F-LIM-02 @T-LIM-002
  Scenario: The fewest counts only when something was answered
    Given a published optional short text with at least 3 characters
    When a person sends it empty
    Then the answer is stored
    When a person sends 1 character
    Then the mistake says "Your answer is 2 characters too short"

  @F-LIM-03 @T-LIM-002
  Scenario: Characters are counted by code points
    Given a published short text with at most 3 characters
    When a person sends 3 emoji
    Then the answer is stored
    When a person sends 4 emoji
    Then the mistake says "Your answer is 1 character too long"

  @F-LIM-03 @T-LIM-004
  Scenario: Browser and server count the same
    Given a published short text with at least 2 and at most 5 characters
    When the same texts are checked in the browser and sent to the server
    Then both give the same verdict for each text

  @F-LIM-03 @T-LIM-004
  Scenario: The server refuses text over the limit
    Given a published short text with at most 5 characters
    When an answer of 6 characters is sent to the server
    Then the request is refused with code "E_VALIDATION"

  @F-LIM-03 @T-LIM-004
  Scenario: The limits belong to the published version
    Given a published short text with at most 5 characters
    When the designer changes the most to 50 and does not publish
    Then version 1 still takes at most 5 characters

  @F-LIM-03 @T-LIM-004
  Scenario: A form made with Part 1 opens as before
    Given a form saved with Part 1 that has no limits
    When it is opened, filled and published
    Then short text takes up to 500 characters and message box up to 5000
    And no format step was needed

  @F-TYP-04 @T-LIM-006
  Scenario: Limits the new type lacks are dropped after a notice
    Given a multiple choice question with at least 2 and at most 3 choices
    When the designer changes it to single choice
    Then the notice names the limits on the number of choices
    When the designer confirms
    Then the question has no limits
    When the designer presses Undo
    Then the question is multiple choice again with at least 2 and at most 3 choices

  @F-TYP-04 @T-LIM-006
  Scenario: A limit both types have stays
    Given a short text question with at least 3 and at most 100 characters
    When the designer changes it to message box
    Then no question is asked
    And the question keeps at least 3 and at most 100

  @F-TYP-04 @T-LIM-006
  Scenario: A most above 500 is dropped on the way to short text
    Given a message box with at least 3 and at most 1200 characters
    When the designer changes it to short text and confirms
    Then the notice named the most of 1200
    And the question keeps at least 3 and has no most
    When the designer presses Undo
    Then the question is a message box with at most 1200 characters

  @F-LIM-05 @T-LIM-007
  Scenario: History names a changed limit
    Given the designer changed the most of "Name" from 100 to 50 characters
    When the history is opened
    Then the entry says 'Limits of "Name" changed'

  @F-LIM-05 @T-LIM-007
  Scenario: History names limits of several questions
    Given the designer changed the limits of 3 questions
    Then the entry says "Limits of 3 questions changed"

  @F-LIM-05 @T-LIM-007
  Scenario: A file keeps the limits
    Given a form with limits on a short text and a multiple choice
    When it is saved as a file and opened again
    Then the new draft has the same limits

  @F-LIM-05 @T-LIM-007
  Scenario: A file with unmeetable limits is refused
    Given a file where a short text has at least 10 and at most 5 characters
    When it is opened
    Then the list says the place and the reason, and nothing is stored

  @F-LIM-01 @F-LIM-02 @T-LIM-008
  Scenario: From the editor to the fill page
    Given the designer sets at least 3 and at most 10 characters on a short text and publishes
    When a person opens the link and types 2 characters
    Then the hint "Between 3 and 10 characters" and the counter "2 of 10 characters" are shown
    When the person presses Send
    Then the mistake says "Your answer is 1 character too short"

  @F-LIM-06
  Scenario: Limits of Part 3 inputs are planned
    Given Part 3 adds the input "Number"
    Then it has a smallest, a largest and the decimals as limits, said on the fill page and refused in the editor when nobody could meet them
