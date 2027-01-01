@part2 @area-sec
Feature: Sections and copying a form

  Background:
    Given the designer has a draft "Event feedback" with three questions

  @F-SEC-01
  Scenario: Add a section
    When the designer adds a section titled "About you" after the first question
    Then the form has a section "About you" in the top container after the first question
    And the order of reading is the first question, then the questions of the section

  @F-SEC-01
  Scenario: A section may have no title
    When the designer adds a section without a title
    Then the section is stored and the editor shows "Untitled section"

  @F-SEC-01
  Scenario Outline: Limits of sections
    When the designer tries to <action>
    Then the request is refused with code "<code>"

    Examples:
      | action                              | code         |
      | add a 51st section                  | E_LIMIT      |
      | add a question that is the 101st    | E_LIMIT      |
      | give a section a title of 201 characters | E_VALIDATION |
      | put a section inside a section      | E_VALIDATION |

  @F-SEC-01
  Scenario: A condition may point to a question in an earlier section
    Given section "A" holds "Did you enjoy it?" and section "B" holds "What went wrong?"
    When "What went wrong?" is shown only when "Did you enjoy it?" is No
    Then the form has no problem

  @F-SEC-02
  Scenario: Rename a section
    Given a section "About you"
    When the designer renames it to "About the day"
    Then the title is "About the day"

  @F-SEC-02
  Scenario: Delete a section and keep its questions
    Given a section with two questions between two other questions
    When the designer deletes the section and keeps its questions
    Then the two questions stand in the top container where the section stood, in the same order

  @F-SEC-02
  Scenario: Delete a section with its questions
    Given a section with two questions
    When the designer deletes the section with its questions
    Then the editor has asked first and named "2 questions"
    And the section and both questions are gone

  @F-SEC-02
  Scenario: Questions that depended on a deleted question are reported
    Given a question in the top container depends on a question in a section
    When the designer deletes the section with its questions
    Then the editor names the question that now has a broken condition
    And publishing waits until it is corrected

  @F-SEC-03
  Scenario: Open and close a section
    Given a section with three questions is open
    When the designer taps its title
    Then it closes and shows its title and "3 questions"
    And the revision of the form has not changed

  @F-SEC-03
  Scenario: A closed section opens for a problem
    Given a closed section holds a question with a problem
    When the designer follows the problem
    Then the section opens and the question is opened

  @F-SEC-04
  Scenario: The fill page shows sections
    Given a published form with two sections
    When a person opens the link
    Then each section title stands above its questions

  @F-SEC-04
  Scenario: A section with nothing shown has no title
    Given the questions of section "B" are all hidden by their conditions
    When a person opens the link
    Then the title "B" is not shown

  @F-SEC-04
  Scenario: Answers do not know sections
    Given a published form with two sections
    When a person sends an answer
    Then the stored answer is flat, keyed by data name

  @F-CPY-01
  Scenario: Copy one of my forms as a start
    Given a published form "Event feedback" with responses and a closing date
    When the designer copies it from the forms list
    Then a new draft "Copy of Event feedback" opens
    And it has the same sections, questions, options and conditions
    And it has revision 1, no published version, no responses, no closing date and no response limit

  @F-CPY-01
  Scenario: The copy freezes nothing
    Given a published form whose question "Email" has the data name "email"
    When the designer copies it and adds a new question labelled "Email"
    Then the new question gets the data name "email" in the copy

  @F-CPY-01
  Scenario: The history of the copy starts with one entry
    When the designer copies a form "Event feedback"
    Then the history of the copy has one entry that says "Copied from Event feedback"

  @F-CPY-01
  Scenario: A form of a newer format cannot be copied
    Given a stored form with format number 99
    When the designer copies it
    Then the request is refused with code "E_FORMAT_TOO_NEW"
