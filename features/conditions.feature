@part1 @area-cnd
Feature: Questions that depend on earlier answers

  Background:
    Given a form with "Did you enjoy it?" (single choice: Yes, No) followed by "What went wrong?" (short text)

  @F-CND-01
  Scenario Outline: The three rules
    Given "What went wrong?" is shown only when "Did you enjoy it?" <rule>
    When the answer to "Did you enjoy it?" is <answer>
    Then "What went wrong?" is <result>

    Examples:
      | rule                | answer  | result |
      | is one of No        | No      | shown  |
      | is one of No        | Yes     | hidden |
      | is none of Yes      | No      | shown  |
      | is none of Yes      | Yes     | hidden |
      | is none of Yes      | nothing | hidden |
      | is given            | Yes     | shown  |
      | is given            | nothing | hidden |

  @F-CND-01
  Scenario: A text question only offers "is given"
    Given a condition is being set on a short text question
    Then only the rule "is given" is offered

  @F-CND-02
  Scenario: A chain follows its first link
    Given "Tell us more" depends on "What went wrong?" being given
    And "What went wrong?" depends on "Did you enjoy it?" being No
    When the answer to "Did you enjoy it?" is Yes
    Then "What went wrong?" and "Tell us more" are hidden
    When the answer to "Did you enjoy it?" is No and "What went wrong?" is answered
    Then both are shown

  @F-CND-03
  Scenario: A hidden required question is not required
    Given "What went wrong?" is required and hidden
    When the person sends the form
    Then no mistake is shown for it
    And it is not in the stored answer

  @F-CND-03
  Scenario: The server refuses an answer to a hidden question
    Given a published version where "What went wrong?" is hidden when "Did you enjoy it?" is Yes
    When an answer arrives with Yes and a text for "What went wrong?"
    Then the request is refused with code "E_HIDDEN_ANSWER"
    And no answer is stored

  @F-CND-04
  Scenario: Typed text comes back
    Given the person typed "Too slow" in "What went wrong?"
    When the person changes "Did you enjoy it?" to Yes and back to No
    Then "What went wrong?" shows "Too slow"

  @F-CND-04
  Scenario: Text of a hidden question is not sent
    Given the person typed "Too slow" in "What went wrong?"
    When the person changes "Did you enjoy it?" to Yes and sends
    Then the stored answer has no value for "What went wrong?"

  @F-CND-05
  Scenario: The editor shows the tie
    Given a question with a condition
    When the designer opens the editor
    Then the question is indented under "Did you enjoy it?"
    And the line reads: If "Did you enjoy it?" is No

  @F-CND-05
  Scenario: A longer chain is indented further
    Given a chain of three questions
    Then each step is indented one level further than the one before it

  @F-CND-06
  Scenario: Deleting the earlier question is allowed and explained
    When the designer deletes "Did you enjoy it?"
    Then the editor says 1 question depends on it
    And Publish is disabled with a button to the affected question

  @F-CND-06
  Scenario: Moving the earlier question below its dependant
    When the designer moves "Did you enjoy it?" below "What went wrong?"
    Then the move is allowed and the editor lists the broken condition
    When the designer moves it back
    Then Publish is enabled

  @F-CND-07
  Scenario: The schema tells valid from invalid answers
    Given a published version with conditions
    Then its answer schema is a draft 2020-12 schema
    And an answer that breaks a condition is invalid and one that follows it is valid

  @F-CND-07
  Scenario: Browser and server agree
    Given the same answer is checked in the browser code and on the server
    Then both give the same result

  @F-CND-07
  Scenario: A value of the wrong shape is refused
    When an answer sends an object where text is expected
    Then the request is refused with code "E_VALIDATION"
