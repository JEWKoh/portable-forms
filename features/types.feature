@part2 @area-typ
Feature: Changing the input type

  @F-TYP-01
  Scenario Outline: Allowed changes
    Given a question of type "<from>" with label, help, required, options and a condition
    When the designer changes its type to "<to>"
    Then the type is "<to>" and id, label, help, required, data name, options, condition and place are as before

    Examples:
      | from       | to         |
      | radio      | checkboxes |
      | shortText  | longText   |

  @F-TYP-01
  Scenario Outline: Changes that say what is lost
    Given a question of type "<from>"
    When the designer changes its type to "<to>"
    Then the editor says first: "<notice>"
    And the type changes only after the designer confirms

    Examples:
      | from       | to        | notice                                                                  |
      | checkboxes | radio     | The limits on the number of choices are removed.                        |
      | longText   | shortText | Answers are limited to 500 characters instead of 5000.                  |
      | email      | shortText | The answer is no longer checked to look like an email address.          |

  @F-TYP-01
  Scenario Outline: Changes that are not in the table
    Given a question of type "<from>"
    When the designer tries to change its type to "<to>"
    Then the request is refused with code "E_VALIDATION"
    And the editor does not offer "<to>"

    Examples:
      | from      | to        |
      | shortText | email     |
      | radio     | shortText |
      | email     | radio     |

  @F-TYP-01
  Scenario: The table is data
    Then every row of the table names two existing input types that differ

  @F-TYP-02
  Scenario: A confirmed change with losses
    Given a multiple choice question with at least 2 and at most 3 choices
    When the designer changes it to single choice and confirms
    Then it is a single choice question with its options and without the limits

  @F-TYP-02
  Scenario: Cancel keeps the question
    Given a multiple choice question with limits
    When the designer starts the change and cancels
    Then the question is as before

  @F-TYP-02
  Scenario: A change without a loss asks nothing
    Given a single choice question
    When the designer changes it to multiple choice
    Then no question is asked and the type is changed

  @F-TYP-02
  Scenario: Published versions and answers stay as they are
    Given a published form with a single choice question "Lunch" and an answer
    When the designer changes "Lunch" to multiple choice and publishes again
    Then version 1 still has a single choice question and the answer is unchanged
    And the data name of "Lunch" is the same

  @F-TYP-03
  Scenario: Limits on the number of choices
    Given a multiple choice question with 4 options
    When the designer sets at least 2 and at most 3
    Then the question keeps both numbers
    And the answer schema of the next version needs 2 to 3 choices

  @F-TYP-03
  Scenario Outline: Wrong limits are refused
    Given a multiple choice question with 4 options
    When the designer sets at least <min> and at most <max>
    Then the request is refused with code "E_VALIDATION"

    Examples:
      | min | max |
      | 3   | 2   |
      | 0   | 2   |
      | 1   | 5   |

  @F-TYP-03
  Scenario: The fill page says the limits
    Given a published multiple choice question with at least 2 and at most 3 choices
    When a person chooses one option and presses Send
    Then the mistake says "Choose at least 2."
    When the person chooses four options and presses Send
    Then the mistake says "Choose at most 3."

  @F-TYP-03
  Scenario: A limit follows the number of options
    Given a multiple choice question with 4 options and at most 4 choices
    When the designer deletes an option
    Then the limit is now 3 and the editor says so
