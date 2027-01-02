@part3 @area-inp
Feature: Simple inputs: phone, web address, number, yes/no, dropdown, rating, "I agree"

  @F-INP-01 @F-INP-15 @T-PHN-001 @T-PHC-001
  Scenario Outline: The phone rule, with the country of the question
    Given a published form with a phone question and the country "<country>"
    When a person answers "<typed>"
    Then the answer is <result>

    Examples:
      | country | typed                | result                                  |
      | SG      | 8123 4567            | stored as +6581234567                   |
      | SG      | +65 8123-4567        | stored as +6581234567                   |
      | MY      | 012-345 6789         | stored as +60123456789                  |
      | GB      | 07400 123456         | stored as +447400123456                 |
      | US      | (201) 555-0123       | stored as +12015550123                  |
      | US      | 201.555.0123         | stored as +12015550123                  |
      | SG      | 8123 456             | refused, not a length for Singapore     |
      | SG      | 8123 45678           | refused, not a length for Singapore     |
      | SG      | 555-CALL-NOW         | refused, has letters                    |
      | SG      | 8123 4567 ext 2      | refused, has letters                    |

  @F-INP-01 @F-INP-15 @T-PHN-001 @T-PHC-001
  Scenario Outline: The server takes only the international form
    Given a published form with a phone question
    When a client sends "<value>"
    Then the answer is <result>

    Examples:
      | value              | result                                        |
      | +6581234567        | accepted                                      |
      | +60123456789       | accepted                                      |
      | +12015550123       | accepted                                      |
      | 81234567           | refused, a + is required                      |
      | +65 8123 4567      | refused, the separators are not stored        |
      | +658123456         | refused, not a length for its country         |
      | +1234567890123456  | refused, more than 15 digits                  |
      | +999123456789      | refused, no country has this calling code     |

  @F-INP-15 @T-PHC-001
  Scenario: The message stands under the number field in red and names the country
    Given a phone question with the country Singapore
    When a person types "abc" and sends
    Then a red message under the number field says "Enter a number like 8123 4567"
    And the same value is refused by the server with E_VALIDATION

  @F-INP-15 @T-PHC-003
  Scenario Outline: The country field finds a country three ways
    Given a phone question
    When a person types "<typed>" into the country field
    Then the list holds "<row>"
    And no flag is shown

    Examples:
      | typed     | row              |
      | singa     | Singapore (+65)  |
      | MY        | Malaysia (+60)   |
      | +44       | United Kingdom (+44) |
      | 65        | Singapore (+65)  |

  @F-INP-15 @T-PHC-003
  Scenario: The country field works with the keyboard and a screen reader
    Given a phone question
    When a person uses the arrow keys, Enter and Escape in the country field
    Then it behaves like the dropdown with search
    And the fields "Country" and "Phone number" are announced with the question label

  @F-INP-15 @T-PHC-002
  Scenario Outline: A number with a country code sets the country
    Given a phone question with the country "<start>"
    When a person pastes or types "<typed>" into the number field
    Then the country field shows "<shown>"
    And the number field still shows exactly "<typed>"

    Examples:
      | start | typed             | shown          |
      | SG    | +60 12-345 6789   | Malaysia (+60) |
      | SG    | +44 7400 123456   | United Kingdom (+44) |
      | SG    | +1 201 555 0123   | United States (+1)   |

  @F-INP-15 @T-PHC-002
  Scenario: A shared calling code keeps the chosen country
    Given a phone question with the country "CA" chosen by the person
    When the person pastes "+1 604 555 0199"
    Then the country field still shows Canada (+1)

  @F-INP-15 @T-PHC-002
  Scenario: A change of country with a number typed keeps the text and checks it again
    Given a phone question with the country Singapore and "8123 4567" typed
    When the person changes the country to United States
    Then the number field still shows "8123 4567"
    And the message says "Enter a number like (201) 555-0123"

  @F-INP-15 @T-PHC-002
  Scenario: Nothing is reformatted while typing
    Given a phone question with the country Singapore
    When a person types "8123-4567" one key at a time
    Then after each key the number field shows what was typed and nothing else

  @F-INP-15 @T-PHC-004
  Scenario: The designer sets the start country
    Given a phone question is open in the editor
    When the designer sets the start country to Malaysia
    Then the form page shows Malaysia (+60) in the country field before anything is typed
    And the history says 'Start country of "Mobile" changed from Singapore to Malaysia.'
    And Singapore is used when the setting is missing

  @F-INP-15 @T-PHC-004
  Scenario: The start country belongs to a phone question only
    Given a question of type short text
    When a form file gives it the field "country"
    Then the file is refused with the place and the reason

  @F-INP-15 @T-PHC-001
  Scenario: The number is never checked for being in use
    Given a phone question
    When a person answers with a number that no one is known to own
    Then the answer is accepted if its length fits the country

  @F-INP-15 @F-CSV-02 @T-CSV-007
  Scenario: Responses and the CSV show the international form
    Given a stored phone answer "+6581234567"
    Then the responses screen shows "+6581234567"
    And the CSV cell is "'+6581234567" with the guard

  @F-INP-15 @T-PHC-002
  Scenario: The phone fields on a small screen and a phone keyboard
    Given a phone question on a screen 320 px wide
    Then the country field stands above the number field
    And the number field has the tokens "tel-national" and the telephone keyboard
    And the country field has the token "tel-country-code"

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
    Given a web address question is open in the editor
    Then the Limits section shows the fixed most and has no field to change it
    When a phone question is open in the editor
    Then the Limits section shows the fixed most and only the field "Start country"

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
      | phone    | shortText | allowed, the phone check and the start country are said to go |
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
    Then there is a row with a picture, a name and a line for each of the 20 inputs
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

  @F-INP-15 @T-LOK-001
  Scenario: A phone is one row, and the open country search takes the whole row
    Given a published phone question
    When a person opens the link
    Then the calling code "+65" and the number field stand on one row
    When the person opens the country search
    Then the search takes the whole row
    When the person chooses "Malaysia (+60)"
    Then the row shows "+60" and the number field again

  @F-FIL-02 @T-LOK-003
  Scenario: A mistake is one short line on the right under its field
    Given a published form with an email, a web address, a number, a date, a date range and a phone
    And a phone of 390 px width
    When the person types "x" in each field and presses Send
    Then each mistake has 5 to 12 words and stands in one line, aligned right, under its own field
    And axe finds no violation
