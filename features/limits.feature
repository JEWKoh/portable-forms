@part2 @area-cls
Feature: Closing date, response limit, CSV and QR code

  Background:
    Given a published form "Event feedback"

  @F-CLS-01
  Scenario: A closing date in the future takes answers
    Given the closing date is tomorrow
    When a person sends an answer
    Then the answer is stored

  @F-CLS-01
  Scenario: After the closing date no answer is taken
    Given the closing date has passed
    When a person sends an answer
    Then the request is refused with code "E_FORM_CLOSED"
    And the fill page says that the form closed on that date

  @F-CLS-01
  Scenario: A stored answer sent again after the closing date
    Given an answer was stored before the closing date
    When the same answer is sent again after the closing date
    Then the stored answer is returned with status 200

  @F-CLS-01
  Scenario: Setting the date needs no new publish
    Given the form was published
    When the designer sets a closing date that has passed
    Then the form takes no answer at once

  @F-CLS-01
  Scenario Outline: A wrong closing date is refused
    When the designer sets the closing date "<date>"
    Then the request is refused with code "E_VALIDATION"

    Examples:
      | date                  |
      | tomorrow              |
      | 1999-12-31T00:00:00Z  |
      | 2101-01-01T00:00:00Z  |
      | 2028-02-30T10:00:00Z  |

  @F-CLS-01
  Scenario: The time is shown in the time of the browser
    Given the closing date is stored as "2028-03-01T17:00:00.000Z"
    When the designer opens the settings in a browser at UTC+8
    Then the field shows 2028-03-02 at 01:00

  @F-CLS-02
  Scenario: The limit is reached
    Given the response limit is 2 and two responses are stored
    When a person sends a third response
    Then the request is refused with code "E_LIMIT"
    And the fill page says that the form has all the answers it takes

  @F-CLS-02
  Scenario: Two responses for the last place
    Given the response limit is 2 and one response is stored
    When two different responses arrive at the same time
    Then one is stored and the other is refused with code "E_LIMIT"
    And two responses are stored, not three

  @F-CLS-02
  Scenario: A stored answer sent again when the form is full
    Given the response limit is 1 and one response is stored
    When the same answer is sent again
    Then the stored answer is returned with status 200

  @F-CLS-02
  Scenario: Deleting a response frees a place
    Given the response limit is 1 and one response is stored
    When the designer deletes the response
    Then a new response is stored

  @F-CLS-02
  Scenario Outline: A wrong limit is refused
    When the designer sets the response limit to <limit>
    Then the request is refused with code "E_VALIDATION"

    Examples:
      | limit  |
      | 0      |
      | 10001  |
      | 2.5    |

  @F-CLS-02
  Scenario: The device version follows the same rules
    Given the device build is opened
    When the closing date passes or the limit is reached
    Then the same codes and the same sentences appear

  @F-CLS-03
  Scenario: Both settings in one place
    When the designer opens the editor
    Then the closing date and the response limit are in one place, worded "Response limit" and "Largest number of responses", each "Not set" when empty

  @F-CLS-03
  Scenario: The fill page shows the date and never the count
    Given a closing date and a limit of 200
    When a person opens the link
    Then the page shows the closing date
    And it does not show how many answers there are or how many places are left

  @F-CLS-03
  Scenario Outline: The reply says why a form is closed
    Given the form is closed because <why>
    When the public form is read
    Then the status is "closed" and the reason is "<reason>"

    Examples:
      | why                        | reason |
      | the designer closed it     | closed |
      | the closing date has passed | date   |
      | the limit is reached       | limit  |

  @F-CSV-01
  Scenario: Export the responses
    Given three responses to the form
    When the designer exports the responses as CSV
    Then the file has a header row with "_id", "_submitted_at", "_version" and one column per data name
    And the rows are newest first
    And a cell holds the text that the responses page shows
    And the file is named after the form title and "responses"

  @F-CSV-01
  Scenario: An empty form gives the header only
    When the designer exports a form with no responses
    Then the file holds the header row only

  @F-CSV-01
  Scenario: Versions with other questions
    Given version 1 has the question "Lunch" and version 2 has "Dinner" instead
    When the designer exports the responses
    Then the columns are those of version 2 and then "lunch"

  @F-CSV-01
  Scenario Outline: A cell never starts a formula
    Given a response whose text starts with "<start>"
    When the designer exports the responses
    Then the cell starts with a single quote before "<start>"

    Examples:
      | start      |
      | =          |
      | +          |
      | -          |
      | @          |
      | a tab      |
      | a return   |

  @F-CSV-01
  Scenario: Commas, quotes and line breaks
    Given a response with a comma, a quote and a line break in its text
    When the designer exports the responses
    Then the field is in quotes, the quote is doubled and the lines end with CR and LF

  @F-CSV-01
  Scenario: Several choices in one cell
    Given a response that chose "Soup" and "Salad"
    When the designer exports the responses
    Then the cell holds "Soup; Salad"

  @F-CSV-01
  Scenario: A question that changed from one choice to several
    Given version 1 has "Lunch" as single choice and version 2 has it as multiple choice
    When the designer exports the responses
    Then each response shows its own text in the "lunch" column

  @F-QRC-01
  Scenario: A code beside the link
    When the designer publishes the form
    Then a QR code of the fill link shows beside the link
    And it has the text alternative "QR code of the link to this form"

  @F-QRC-01
  Scenario: The code is the link that Copy link copies
    When the designer publishes the form
    Then the code is made from exactly the link that "Copy link" copies

  @F-QRC-01
  Scenario: The code needs nothing the page policy forbids
    When the designer publishes the form in the device build
    Then the code is shown and the page reports no policy violation
