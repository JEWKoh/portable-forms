@part1 @area-frm
Feature: Forms

  Background:
    Given the designer has opened Portable Forms

  @F-FRM-01
  Scenario: The list shows forms newest first
    Given the forms "Lunch order" and then "Event feedback" exist
    When the designer opens the forms list
    Then "Event feedback" is above "Lunch order"
    And each row shows its status and response count

  @F-FRM-01
  Scenario: The list is empty
    Given no forms exist
    When the designer opens the forms list
    Then the text "No forms yet. Create your first one." is shown

  @F-FRM-01
  Scenario: The list continues with a cursor
    Given 30 forms exist and a page holds 25
    When the designer asks for the next page with the cursor
    Then the remaining 5 forms are returned and no cursor follows

  @F-FRM-02
  Scenario: Create a form
    When the designer creates a form titled "Lunch order" with a new id
    Then the form is a draft with revision 1 and no questions

  @F-FRM-02
  Scenario: Creating twice stores one form
    Given the designer has created a form with id "form-0001"
    When the same create request is sent again
    Then only one form exists

  @F-FRM-02
  Scenario: The same id with other content is refused
    Given the designer has created a form with id "form-0001"
    When a create request for "form-0001" has another title
    Then the request is refused with code "E_CONFLICT"

  @F-FRM-02
  Scenario: An empty title is refused
    When the designer creates a form with an empty title
    Then the request is refused with code "E_VALIDATION"

  @F-FRM-03
  Scenario: Change the title
    Given a form at revision 1
    When the designer changes the title based on revision 1
    Then the form is at revision 2

  @F-FRM-03
  Scenario: A stale change is refused
    Given a form at revision 2
    When the designer saves a change based on revision 1
    Then the request is refused with code "E_CONFLICT"
    And the stored form is unchanged

  @F-FRM-03
  Scenario: A change without a revision is refused
    Given a form at revision 2
    When the designer saves a change with no revision
    Then the request is refused with code "E_PRECONDITION_REQUIRED"

  @F-FRM-03
  Scenario: A form with a newer format is refused
    Given a stored form with format number 99
    When the designer opens it
    Then the request is refused with code "E_FORMAT_TOO_NEW"

  @F-FRM-04
  Scenario: Publish freezes a version
    Given a valid draft with two questions
    When the designer publishes it
    Then version 1 exists and the form status is "published"
    When the designer changes a label and publishes again
    Then version 2 exists and version 1 still holds the old label

  @F-FRM-04
  Scenario: Publish is refused for a question without a text
    Given a draft whose second question still has the placeholder "Untitled question"
    When the designer publishes it
    Then the request is refused with code "E_VALIDATION"
    And the problem says "Question 2 has no text yet."
    And no version is made and no data name "untitled_question" is frozen
    When the designer types a text for that question and publishes again
    Then version 1 exists

  @F-FRM-04
  Scenario: Publish refuses unfinished
    Given a draft with a single choice that has one option with a text and one option without
    When the designer publishes it
    Then the request is refused with code "E_VALIDATION"
    And the problem says "Question 1 needs at least 2 options."
    And no version is made
    When the designer gives a text to the second option and publishes again
    Then version 1 exists
    And the server and the device refuse in the same way

  @F-FRM-04
  Scenario: Publish shows what is missing under the fields
    Given a draft with an empty question text and a choice with one empty option
    When the designer presses Publish
    Then the first unfinished question opens and the focus is on its first empty field
    And each empty field has a red edge and the words "Please fill in this field" under it
    And a question in the list that is unfinished has the same words under its row
    When the designer types in the field
    Then the words under that field are gone and the others stay

  @F-FRM-04
  Scenario: Publish is refused for a broken condition
    Given a draft with a condition that points to a question that is deleted
    When the designer publishes it
    Then the request is refused with code "E_VALIDATION"
    And the problem names the question

  @F-FRM-04
  Scenario: The data name stays after the first publish
    Given a published question labelled "Your email"
    When the designer renames the label to "Contact address" and publishes again
    Then the data name is still "your_email"

  @F-FRM-04
  Scenario: A save that changes a frozen data name is refused
    Given a published question labelled "Your email"
    When a client saves the form with the data name "contact_address" for that question
    Then the request is refused with code "E_VALIDATION"
    And the stored form keeps the data name "your_email"

  @F-FRM-04
  Scenario: A deleted question cannot return with another data name
    Given a published question labelled "Your email" that was deleted
    When a client saves a form where that question id is back with the data name "contact_address"
    Then the request is refused with code "E_VALIDATION"

  @F-FRM-04
  Scenario: The frozen names are not part of a version
    Given a published form
    Then the stored form lists the frozen names
    And the version holds a copy of the form without them

  @F-FRM-05
  Scenario: Close a published form
    Given a published form
    When the designer closes it
    Then the form status is "closed"

  @F-FRM-05
  Scenario: Close a form that was never published
    Given a draft form
    When the designer closes it
    Then the request is refused with code "E_FORM_NOT_PUBLISHED"

  @F-FRM-06
  Scenario: Delete a form with its responses
    Given a published form with two responses
    When the designer deletes the form and confirms
    Then the form, its versions and its responses are gone
    And deleting it again fails with code "E_NOT_FOUND"
