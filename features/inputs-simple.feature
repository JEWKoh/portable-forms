@part3 @area-inp
Feature: Simple inputs: phone, web address, number, yes/no, dropdown, rating, "I agree"

  @F-INP-01 @T-PHN-001
  Scenario Outline: The phone rule
    Given a published form with a phone question
    When a person answers "<typed>"
    Then the answer is <result>

    Examples:
      | typed               | result                       |
      | +65 6123-4567       | stored as +6561234567        |
      | (02) 1234.5678      | stored as 0212345678         |
      | 12345               | refused, fewer than 7 digits |
      | +1234567890123456   | refused, more than 15 digits |
      | 555-CALL-NOW        | refused, has letters         |

  @F-INP-01 @T-PHN-001
  Scenario: The message stands under the field in red
    Given a phone question
    When a person types "abc" and sends
    Then a red message under the field says what is wrong
    And the same value is refused by the server with E_VALIDATION

  @F-INP-02 @T-URL-001
  Scenario Outline: The web address rule
    Given a published form with a web address question
    When a person answers "<typed>"
    Then the answer is <result>

    Examples:
      | typed                    | result                    |
      | https://example.org/a?b=1 | accepted                  |
      | http://example.org       | accepted                  |
      | javascript:alert(1)      | refused                   |
      | data:text/html,hi        | refused                   |
      | file:///etc/passwd       | refused                   |
      | https://                 | refused, no domain        |

  @F-INP-02 @T-URL-001
  Scenario: An address is shown as text
    Given a stored answer "https://example.org"
    Then the responses screen, the history and the CSV show it as text and never as a link

  @F-INP-01 @F-INP-02 @T-LIM-010
  Scenario: Phone and web address show a fixed most in the editor
    Given a phone question is open in the editor
    Then the Limits section shows the fixed most and has no field to change it

  @F-INP-03 @T-NUM-001
  Scenario Outline: The number rule
    Given a number question with unit "SGD", smallest 0, largest 1000 and 2 decimals
    When a person answers "<typed>"
    Then the answer is <result>

    Examples:
      | typed   | result                   |
      | 12.50   | accepted                 |
      | 1e5     | refused, not plain       |
      | abc     | refused, has letters     |
      | -1      | refused, below smallest  |
      | 1000.01 | refused, above largest   |
      | 1.234   | refused, too many decimals |

  @F-INP-03 @T-NUM-002
  Scenario Outline: Comma or dot as the browser language writes it
    Given the browser language is "<language>"
    When a person types "<typed>" in a number question
    Then <outcome>

    Examples:
      | language | typed | outcome                                     |
      | de       | 12,5  | 12.5 is stored                              |
      | en       | 12.5  | 12.5 is stored                              |
      | en       | 1,234 | the page asks whether 1234 or 1.234 is meant |
      | de       | 1.234 | the page asks whether 1234 or 1.234 is meant |

  @F-INP-03 @T-LIM-010
  Scenario: The number limits are said before typing
    Given a number question with smallest 0 and largest 100
    Then the hint says "Between 0 and 100" and the unit stands beside the box

  @F-INP-04 @T-YNO-001
  Scenario Outline: Yes/no takes only a value that exists
    Given a published form with a yes/no question
    When a person sends "<value>"
    Then the answer is <result>

    Examples:
      | value | result   |
      | yes   | accepted |
      | no    | accepted |
      | maybe | refused  |
      | true  | refused  |

  @F-INP-05 @T-DRP-001
  Scenario: A dropdown with search
    Given a dropdown question with 30 options
    When a person types "ber" into the box
    Then only the options that contain "ber" are listed
    And the arrow keys, Enter and Escape work

  @F-INP-05 @T-DRP-001
  Scenario: A dropdown needs two options with a text
    Given a dropdown question with one option
    Then the editor refuses to publish and says why
    And an option without a text is refused

  @F-INP-06 @T-RAT-001
  Scenario Outline: Star rating
    Given a rating question with <stars> stars
    When a person sends "<value>"
    Then the answer is <result>

    Examples:
      | stars | value | result   |
      | 5     | 5     | accepted |
      | 5     | 6     | refused  |
      | 3     | 0     | refused  |
      | 10    | 10    | accepted |

  @F-INP-06 @T-LIM-010
  Scenario Outline: The number of stars is limited to 3 to 10
    Given a rating question
    When the designer sets <stars> stars
    Then the setting is <result>

    Examples:
      | stars | result                                   |
      | 2     | refused with a sentence, nothing saved   |
      | 3     | saved                                    |
      | 10    | saved                                    |
      | 11    | refused with a sentence, nothing saved   |

  @F-INP-07 @T-AGR-001
  Scenario: "I agree" is never ticked in advance
    Given a published form with an "I agree" question
    When a person opens the link
    Then the box is not ticked

  @F-INP-07 @T-AGR-001
  Scenario: A required "I agree" must be ticked
    Given a required "I agree" question
    When a person sends without ticking it
    Then a red message says it must be ticked
    And the server refuses a missing answer with E_VALIDATION

  @F-LIM-07 @T-LIM-009
  Scenario: The counter is seen at once and heard after a pause
    Given a published short text with at most 100 characters
    When a person types 12 characters
    Then the visible counter reads "12 of 100 characters" without waiting
    And the polite live region still holds the old text
    When 800 ms pass without typing
    Then the polite live region reads "12 of 100 characters"

  @F-LIM-07 @T-LIM-009
  Scenario: A question without a limit shows no hint
    Given a published short text without a limit of its own
    Then no hint and no counter are shown

  @F-SUG-01 @T-SUG-001
  Scenario Outline: The editor suggests a control
    Given a single choice question with <count> options
    Then the editor suggests <control>
    And nothing changes until the designer taps the suggestion

    Examples:
      | count | control       |
      | 2     | yes/no        |
      | 4     | single choice |
      | 15    | dropdown      |

  @F-TYP-04 @T-TYP-007
  Scenario Outline: The new type changes
    Given a question of type "<from>"
    When the designer changes its type to "<to>"
    Then the change is <result>

    Examples:
      | from     | to        | result                             |
      | dropdown | radio     | allowed                            |
      | radio    | dropdown  | allowed                            |
      | radio    | yesNo     | allowed with exactly two options   |
      | yesNo    | dropdown  | allowed                            |
      | phone    | shortText | allowed, the phone check is said to go |
      | email    | shortText | allowed                            |
      | number   | rating    | allowed                            |
      | rating   | slider    | allowed                            |
      | phone    | number    | refused                            |

  @F-TYP-04 @T-TYP-007
  Scenario: A change that loses a setting says so first
    Given a number question with smallest, largest and 2 decimals
    When the designer changes it to rating
    Then the editor lists the settings that go and waits for a confirmation
    And Undo brings the settings back

  @F-ADD-03 @T-ADD-004
  Scenario: Every new input has a picture and a line in the Add question list
    Given the Add question list is open
    Then there is a row with a picture, a name and a line for each of the 19 inputs
    And each row is at least 44 px high

  @F-CND-08 @F-HIS-07 @F-IMP-05 @F-CSV-02 @T-CND-012 @T-HIS-012 @T-IMP-008 @T-CSV-007
  Scenario: The simple inputs join conditions, history, the JSON file and the CSV
    Given a form with each simple input
    Then a condition can point to yes/no, dropdown, rating and "I agree"
    And the history names a changed limit in words
    And the JSON file keeps every input and its limits and refuses a wrong one with place and reason
    And the CSV holds one cell per question and a negative number starts with a single quote

  @F-ATK-01 @T-SEC-010
  Scenario: Hostile text in every simple input stays text
    Given text such as "<script>", "javascript:" and "{\"$gt\":\"\"}" in each label, help text, unit and option
    When it is typed, published, filled and exported
    Then it is shown only as text and stored unchanged

  @F-ATK-01 @T-SEC-011
  Scenario: Wrong shapes are refused for every simple input
    Given a published form with each simple input
    When an object, a list or a number is sent in place of a text, or a key such as "$where" or "__proto__"
    Then the server refuses it with a 4xx and stores nothing
