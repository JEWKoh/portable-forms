@part1 @area-ans
Feature: Answers

  Background:
    Given a published form "Lunch order" with a single choice "Main dish" and a short text "Name"

  @F-ANS-01
  Scenario: Answers are listed newest first with labels
    Given the answers "first" and then "second" were sent
    When the designer opens the answers
    Then "second" is above "first"
    And each value shows the question label and the label of the chosen option (answers hold its value)

  @F-ANS-01
  Scenario: Labels of an older version
    Given an answer was sent for version 1 and the label was changed in version 2
    When the designer opens the answers
    Then the answer shows the label of version 1

  @F-ANS-01
  Scenario: Answers continue with a cursor
    Given 30 answers exist and a page holds 10
    When the designer pages through all answers
    Then every answer appears once

  @F-ANS-01
  Scenario: No answers yet
    When the designer opens the answers
    Then the text "No answers yet." is shown

  @F-ANS-02
  Scenario: Delete one answer
    Given two answers exist
    When the designer deletes one and confirms
    Then only the other answer remains

  @F-ANS-02
  Scenario: Delete an answer that is gone
    When the designer deletes an answer that does not exist
    Then the request is refused with code "E_NOT_FOUND"
