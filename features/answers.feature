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
