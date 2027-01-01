@part1 @area-sto
Feature: Storage and the two ways to run

  @F-STO-01
  Scenario: Server mode uses only its own collections
    Given the server runs with a database
    When a form is created, published, filled and read back
    Then only "pf_forms", "pf_versions" and "pf_answers" were written

  @F-STO-02
  Scenario: Device mode needs no server
    Given the device build is opened in a browser
    When the designer creates, publishes and fills a form and reads the responses
    Then the same screens work with no server
    And a line says where the data stays

  @F-STO-03
  Scenario Outline: The store contract
    Given the "<store>" store is empty
    Then it reads by id, creates if absent, replaces only when the revision matches, deletes, and lists newest first with a cursor

    Examples:
      | store      |
      | memory     |
      | browser    |
      | PostgreSQL |
      | MongoDB    |

  @F-STO-04
  Scenario: An older format is converted on read
    Given a stored form with format number 0
    When it is read
    Then it is converted to the current format step by step

  @F-STO-04
  Scenario: A newer format is refused and left alone
    Given a stored form with format number 99
    When it is read or replaced
    Then the request is refused with code "E_FORMAT_TOO_NEW"
    And the stored form is unchanged

  @F-STO-05
  Scenario: The migrate command is repeatable
    Given an empty database
    When the migrate command runs twice
    Then the database is on the newest step and the second run changes nothing

  @F-STO-05
  Scenario: The server refuses a database on the wrong step
    Given a database on step 0
    When the server starts
    Then it stops with a plain message that names the step it needs

  @F-STO-06
  Scenario: Pages are published after a merge to main
    Given a change is merged to main
    When the workflow has run
    Then the device build opens at its GitHub Pages address, also on an iPhone

  @F-STO-06
  Scenario: A pull request builds but does not publish
    Given a pull request is open
    When the workflow runs
    Then the device build is made and nothing is published
