@part1 @area-ans
Feature: Responses

  # The designer reads "responses". A person who fills in a form reads "answer" (D-42). The API keeps the names answers and answer.

  Background:
    Given a published form "Lunch order" with a single choice "Main dish" and a short text "Name"

  @F-ANS-01
  Scenario: Responses are listed newest first with labels
    Given the responses "first" and then "second" were sent
    When the designer opens the responses page
    Then "second" is above "first"
    And each value shows the question label and the label of the chosen option (answers hold its value)

  @F-ANS-01
  Scenario: Labels of an older version
    Given a response was sent for version 1 and the label was changed in version 2
    When the designer opens the responses page
    Then the response shows the label of version 1

  @F-ANS-01
  Scenario: Responses continue with a cursor
    Given 30 responses exist and a page holds 10
    When the designer pages through all responses
    Then every response appears once

  @F-ANS-01
  Scenario: No responses yet
    When the designer opens the responses page
    Then the page is headed "Responses" and the text "No responses yet." is shown

  @F-ANS-01
  Scenario: The button Responses is there once the form was published
    Given a draft that was never published
    Then the editor has no button "Responses"
    When the designer publishes it
    Then the editor has the button "Responses"

  @F-ANS-02
  Scenario: Delete one response
    Given two responses exist
    When the designer deletes one and confirms
    Then only the other response remains

  @F-ANS-02
  Scenario: Delete a response that is gone
    When the designer deletes a response that does not exist
    Then the request is refused with code "E_NOT_FOUND"

  @NF-SEC-11
  Scenario: Text that looks like code stays text
    Given a person answers a short text with "Robert'); DROP TABLE pf_answers;-- <script>alert(1)</script> {"$gt":""} 5 < 7"
    When the answer is sent
    Then the response is stored with exactly that text
    And the page of responses shows it as text and no script runs
    And the same text in the form title, a question, a help text, an option and a section title also shows as text on every screen

  @NF-SEC-11
  Scenario: An object, a list or a number in the place of a text is refused
    When an answer arrives whose value is {"$gt": ""}, a list, a number or true
    Then the request is refused with a code in the 4xx range
    And nothing is stored
