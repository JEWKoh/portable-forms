@part1 @area-fil
Feature: Filling a form

  Background:
    Given a published form "Event feedback" with an email question, a required short text and a single choice

  @F-FIL-01
  Scenario: Open the link and send
    When a person opens the link of the form
    Then the questions show on one long page
    When the person answers every question and presses Send
    Then a thank-you text is shown
    And one answer is stored

  @F-FIL-02
  Scenario: All mistakes at once
    When the person presses Send with an empty required text, a wrong email and nothing chosen
    Then three mistakes are shown, each under its own field with a red edge
    And the empty required text says "Please fill in this field"
    And a screen reader hears "Please check 3 answers before sending."
    And the page shows the first mistake and the focus is on it

  @F-FIL-02
  Scenario: A mistake goes when the value is valid
    Given a mistake is shown beside the email
    When the person types a valid email
    Then that mistake is gone and the others stay

  @F-FIL-02
  Scenario Outline: The email rule
    Given a published form with an email question
    When the person sends the address "<address>"
    Then the answer is <result>

    Examples:
      | address            | result   |
      | name@example.com   | stored   |
      | o'neil@example.org | stored   |
      | a..b@example.com   | refused  |
      | .a@example.com     | refused  |
      | a.@example.com     | refused  |
      | a@example          | refused  |
      | a@example.c        | refused  |
      | a@-example.com     | refused  |

  @F-FIL-03
  Scenario: A reload keeps what was typed
    Given the person typed in two questions
    When the page is reloaded
    Then both values are back

  @F-FIL-03
  Scenario: A lost connection keeps what was typed
    Given the connection is lost
    When the person presses Send
    Then a message says the answer was not sent and every value stays
    When the connection is back and the person presses Send again
    Then exactly one answer is stored

  @F-FIL-03
  Scenario: Kept values are cleared after sending
    When the person sends a valid answer
    And opens the link again
    Then the questions are empty

  @F-FIL-04
  Scenario: Sending twice stores one answer
    Given an answer with id "answer-001" is stored
    When the same answer arrives again
    Then one answer is stored

  @F-FIL-04
  Scenario: Sending again after a reload stores one answer
    Given an answer was sent and the connection dropped before the reply
    When the person reloads the page and sends the same values again
    Then one answer is stored

  @F-FIL-04
  Scenario: The same id with other values is refused
    Given an answer with id "answer-001" is stored
    When an answer with id "answer-001" arrives with other values
    Then the request is refused with code "E_CONFLICT"

  @F-FIL-04
  Scenario: Sending again after the form was closed returns the stored answer
    Given an answer with id "answer-001" is stored
    And the form is closed
    When the same answer arrives again
    Then the stored answer is returned
    And one answer is stored

  @F-FIL-05
  Scenario: A draft has no fill page
    Given a form that was never published
    When a person opens its link
    Then the request is refused with code "E_FORM_NOT_PUBLISHED"

  @F-FIL-05
  Scenario: A closed form takes no answers
    Given the form is closed
    When a person opens its link
    Then "This form takes no more answers." is shown
    And an answer sent to it fails with code "E_FORM_CLOSED"

  @F-FIL-05
  Scenario: An unknown form
    When a person opens a link to a form that does not exist
    Then the request is refused with code "E_NOT_FOUND"

  @F-FIL-07
  Scenario: Short options stand side by side
    Given a single choice question with the options "Male", "Female" and "Unknown"
    When a person opens the form on a screen of 320 px, of 440 px and of 1280 px
    Then the options stand in 2, 3 and 3 columns, read from left to right
    And the page is never wider than the screen

  @F-FIL-07
  Scenario: A long option puts all options one below the other
    Given a multiple choice question with the options "Yes" and "No, and I would like somebody to call me"
    When a person opens the form
    Then the options stand one below the other

  @F-FIL-06
  Scenario: An answer keeps its version
    Given a person opened version 1
    And the designer published version 2
    When the person sends the answer for version 1
    Then the answer is stored with version 1
