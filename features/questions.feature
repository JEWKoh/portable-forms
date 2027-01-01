@part1 @area-qst
Feature: Questions and the editor

  Background:
    Given a draft form "Lunch order" is open in the editor

  @F-QST-01
  Scenario Outline: Add each of the five inputs
    When the designer adds a question of type "<type>"
    Then the form has one question of type "<type>" with a data name

    Examples:
      | type            |
      | short text      |
      | message box     |
      | email           |
      | single choice   |
      | multiple choice |

  @F-QST-01
  Scenario: A sixth input does not exist
    When the designer opens the list of inputs
    Then exactly five inputs are offered, each as a row with a picture, a name and one line of help

  @F-QST-02
  Scenario: Edit a question
    Given a question labelled "Main dish"
    When the designer changes the label to "Main course" and marks it required
    Then the question shows "Main course" and is required

  @F-QST-02
  Scenario: Text with a sign that looks like markup is kept as it is
    Given a question labelled "Is 5 < 7 & O'Neil right?"
    When the designer saves and opens the form again
    Then the label is "Is 5 < 7 & O'Neil right?" with no change
    And the fill page shows the same text

  @F-QST-02
  Scenario: A question added after the first publish follows its label
    Given a published form
    And the designer adds a question labelled "Phone"
    When the designer renames it to "Mobile phone"
    Then its data name is "mobile_phone"
    When the form is published
    And the designer renames it to "Cell"
    Then its data name is still "mobile_phone"

  @F-QST-02
  Scenario: A published name is not given again
    Given a published question labelled "Mail" that is then deleted
    When the designer adds a question labelled "Mail"
    Then its data name is "mail_2"

  @F-QST-02
  Scenario: Options get values from their labels
    Given a choice question with the options "18 or over" and "Under 18"
    Then their values are "18_or_over" and "under_18"
    When the question is published and the option "Under 18" is deleted and a new option "Under 18" is added
    Then the new value is "under_18_2"

  @F-QST-02
  Scenario: A new question and its options show placeholders
    When the designer adds a single choice question without a text
    Then the field "Question" is empty and shows the placeholder "Untitled question"
    And the field "Option 1" is empty and shows the placeholder "Option 1"
    When the designer types "Will you come?" and then clears the field
    Then the placeholder "Untitled question" is there again and no mistake is shown
    And the stored label is still "Untitled question" and the data name is still made from it

  @F-QST-02
  Scenario: A text that starts like a placeholder keeps every letter
    When the designer types "Untitled question about food" in the field "Question"
    And the designer types "Option 1 with rice" in the field "Option 1"
    Then each field shows the whole text that was typed
    When the designer clears a field
    Then the placeholder is there again

  @F-QST-02
  Scenario: Equal labels get different data names
    When the designer adds two questions both labelled "Name"
    Then their data names are "name" and "name_2"

  @F-QST-03
  Scenario: Copy a question
    Given a choice question with three options
    When the designer copies it
    Then a new question with the same options and new ids stands right after it

  @F-QST-03
  Scenario: Copy is refused at 100 questions
    Given the form has 100 questions
    When a copy is requested
    Then the request is refused with code "E_LIMIT"

  @F-QST-04
  Scenario: Delete a question that others depend on
    Given question B depends on question A
    When the designer deletes question A
    Then question B stays and is marked "needs a new condition"

  @F-QST-05
  Scenario: Move a question down
    Given the questions "A", "B", "C" in this order
    When the designer presses down on "A"
    Then the order is "B", "A", "C"
    And the focus stays on "A"

  @F-QST-05
  Scenario: The first question cannot go up
    Given the questions "A", "B" in this order
    Then the up button of "A" is disabled

  @F-QST-06
  Scenario: Undo and redo
    Given the designer added "A", then "B", then deleted "A"
    When the designer presses Undo twice
    Then the form holds only "A"
    When the designer presses Redo once
    Then the form holds "A" and "B"

  @F-QST-06
  Scenario: Nothing to undo
    Given no change was made
    Then the Undo button is disabled

  @F-QST-07
  Scenario: The count shows from 80
    Given the form has 79 questions
    Then no count is shown
    When the designer adds one question
    Then "80 of 100 questions" is shown

  @F-QST-07
  Scenario: Adding stops at 100
    Given the form has 100 questions
    Then the add button is disabled and says why

  @F-QST-07
  Scenario: The server refuses 101 questions
    When a form with 101 questions is sent
    Then the request is refused with code "E_LIMIT"

  @F-QST-08
  Scenario: Changes save by themselves
    When the designer types a new title and waits
    Then the text "Unsaved changes" is followed by "Saving..." and then "All changes saved"

  @F-QST-08
  Scenario: A failed save is retried
    Given the server does not answer
    When the designer changes the title
    Then the text "Not saved. Trying again." is shown
    When the server answers again
    Then the text "All changes saved" is shown

  @F-QST-08
  Scenario: Another save came first
    Given the form was saved from another window
    When the designer changes the title
    Then saving stops and "This form changed elsewhere. Reload to see it." is shown
    And the local changes are kept

  @F-LAY-01
  Scenario: Phone layout
    Given a phone-sized screen
    When the designer taps a question row
    Then the question covers the whole screen and a Back button is shown

  @F-LAY-01
  Scenario: Wide layout
    Given a wide screen
    When the designer clicks a question row
    Then the question stands beside the list
