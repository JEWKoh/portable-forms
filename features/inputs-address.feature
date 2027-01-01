@part3 @area-inp
Feature: Address input, in the kind Singapore or any country

  @F-INP-16 @T-ADR-001
  Scenario Outline: The Singapore address, part by part
    Given a required address question of the kind Singapore
    When a person gives lines "<lines>", unit "<unit>", building "<building>" and postal code "<postal>"
    Then the answer is <result>

    Examples:
      | lines                | unit   | building       | postal  | result                                        |
      | 12 Example Road      | #03-45 | Sample Court   | 123456  | accepted                                      |
      | 12 Example Road      |        |                | 123456  | accepted, the optional parts are left out     |
      | 12 Example Road      |        |                | 123 456 | accepted, stored as 123456                    |
      |                      |        |                | 123456  | refused, the street is missing                |
      | 12 Example Road      |        |                |         | refused, the postal code is missing           |
      | 12 Example Road      |        |                | 12345   | refused, fewer than 6 digits                  |
      | 12 Example Road      |        |                | 1234567 | refused, more than 6 digits                   |
      | 12 Example Road      |        |                | 12A456  | refused, has a letter                         |

  @F-INP-16 @T-ADR-001
  Scenario Outline: The any-country address, part by part
    Given a required address question of the kind any country
    When a person gives country "<country>", address "<address>" and postal code "<postal>"
    Then the answer is <result>

    Examples:
      | country | address                         | postal   | result                                     |
      | GB      | 1 Example Lane, Sampleton       | AB1 2CD  | accepted                                   |
      | GB      | 1 Example Lane, Sampleton       |          | accepted, the postal code is optional      |
      | US      | 1 Example Street\nSampletown    | 12345    | accepted, with two lines                   |
      |         | 1 Example Lane                  | AB1 2CD  | refused, the country is missing            |
      | GB      |                                 | AB1 2CD  | refused, the address is missing            |
      | GB      | 1\n2\n3\n4\n5\n6                | AB1 2CD  | refused, more than 5 lines                 |
      | XX      | 1 Example Lane                  | AB1 2CD  | refused, not a country of the list         |

  @F-INP-16 @T-ADR-001
  Scenario: Each part missing is named under its own field
    Given a required address question of the kind Singapore
    When a person sends with every part empty
    Then the message "Enter the block or house number and street." stands under "Block or house number and street"
    And the message "Enter a postal code of 6 digits, like 238801." stands under "Postal code"
    And no message stands under "Unit number" or "Building name"

  @F-INP-16 @T-ADR-001
  Scenario Outline: Required against not required
    Given an address question of the kind Singapore that is <required>
    When a person fills <filled>
    Then the answer is <result>

    Examples:
      | required     | filled                           | result                                       |
      | required     | nothing                          | refused, the question is required            |
      | not required | nothing                          | accepted, no answer is stored                |
      | not required | street and postal code           | accepted                                     |
      | not required | the street only                  | refused, the postal code is missing          |
      | not required | the unit only                    | refused, the street and the postal code are missing |

  @F-INP-16 @T-ADR-002
  Scenario: One group with a legend and a visible label for each part
    Given an address question with the label "Home address"
    Then the parts stand in one group named "Home address"
    And each part has a visible label
    And each error stands under its own field and is linked to it for a screen reader

  @F-INP-16 @T-ADR-002
  Scenario Outline: Autocomplete and keyboards
    Given an address question of the kind <kind>
    Then the part "<part>" has the token "<token>" and the keyboard "<keyboard>"

    Examples:
      | kind         | part                              | token          | keyboard |
      | Singapore    | Block or house number and street  | address-line1  | text     |
      | Singapore    | Unit number                       | address-line2  | text     |
      | Singapore    | Building name                     | none           | text     |
      | Singapore    | Postal code                       | postal-code    | numeric  |
      | any country  | Country                           | country        | text     |
      | any country  | Address                           | street-address | text     |
      | any country  | Postal code                       | postal-code    | text     |

  @F-INP-16 @T-ADR-002
  Scenario: The any-country address has one free box for the whole address
    Given an address question of the kind any country
    Then the box "Address" holds up to 5 lines
    And its help reads "as you would write it on an envelope"

  @F-INP-16 @T-ADR-002
  Scenario: The parts are stacked on a small screen
    Given an address question on a screen 320 px wide
    Then every part stands under the one before it and nothing scrolls sideways

  @F-INP-16 @T-ADR-002
  Scenario: The country of an address is the same searchable field as the phone
    Given an address question of the kind any country
    When a person types "Malay" into the country field
    Then the list holds "Malaysia (+60)"
    And no flag is shown

  @F-INP-16 @T-ADR-001
  Scenario: The stored answer is one object with fixed names
    Given a published form with an address question of the kind Singapore
    When a person gives a street, a postal code with a space and no unit
    Then the stored answer has only the names "country", "lines" and "postalCode"
    And "country" is "SG" and "postalCode" has no space

  @F-INP-16 @T-ADR-001 @T-SEC-011
  Scenario Outline: The server refuses a wrong shape or an unknown name
    Given a published form with an address question
    When a client sends <sent>
    Then the server refuses it with a 4xx and stores nothing

    Examples:
      | sent                                              |
      | a text in place of the object                     |
      | a list in place of the object                     |
      | a number in place of the object                   |
      | an object with the name "$where"                  |
      | an object with the name "__proto__"               |
      | an object with the name "city"                    |
      | an object with a number as a part                 |
      | an object with an object as a part                |
      | an object with a list as a part                   |

  @F-INP-16 @T-ADR-001
  Scenario: An object sent to another input is refused
    Given a published form with a short text question
    When a client sends an address object to it
    Then the server refuses it with a 4xx and stores nothing

  @F-INP-16 @F-ATK-01 @T-SEC-010 @T-SEC-011
  Scenario Outline: Very long or hostile text in every part
    Given a published form with an address question of the kind <kind>
    When a client sends <sent> in the part "<part>"
    Then the server refuses a text above the fixed most with a 4xx and stores nothing
    And a hostile text within the most is stored unchanged and shown only as text

    Examples:
      | kind         | part       | sent                                                  |
      | Singapore    | lines      | 201 characters, and "<script>" within the most        |
      | Singapore    | unit       | 21 characters, and "{\"$gt\":\"\"}" within the most   |
      | Singapore    | building   | 101 characters, and "javascript:alert(1)"             |
      | Singapore    | postalCode | 7 digits, and "<script>"                              |
      | Singapore    | country    | "SGP", and "__proto__"                                |
      | any country  | lines      | 501 characters, and 6 lines                           |
      | any country  | postalCode | 21 characters, and "=HYPERLINK(1)"                    |
      | any country  | country    | "GBR", and "$where"                                   |

  @F-INP-16 @T-ADR-001
  Scenario: The answer is refused when it is too big as a whole
    Given a published form with an address question
    When every part holds its fixed most
    Then the answer is still smaller than the body limit and is accepted

  @F-INP-16 @F-CND-08 @T-ADR-003
  Scenario: A condition on an address can only ask whether it is given
    Given a question with a condition on an address question
    Then the only choice is "is given"
    And the condition is met when the address has an answer

  @F-INP-16 @F-TYP-04 @T-ADR-003
  Scenario Outline: The type change of an address
    Given a question of type "address"
    When the designer changes its type to "<to>"
    Then the change is <result>

    Examples:
      | to        | result                                                        |
      | longText  | allowed, the notice says the parts become one text            |
      | shortText | refused                                                       |
      | phone     | refused                                                       |
      | radio     | refused                                                       |

  @F-INP-16 @F-TYP-04 @T-ADR-003
  Scenario: No other type changes into an address
    Given a question of type "longText"
    When the designer opens the type change
    Then "Address" is not offered

  @F-INP-16 @F-CSV-02 @T-ADR-003
  Scenario: The CSV has one column for each part
    Given a form with an address question with the data name "home_address" of the kind Singapore
    And one response with a street, a postal code and no unit
    When the responses are exported as CSV
    Then the header holds "home_address.lines", "home_address.unit", "home_address.building", "home_address.postalCode" and "home_address.country"
    And the cell of "home_address.unit" is empty
    And a cell that starts with "=", "+", "-", "@" gets a single quote

  @F-INP-16 @T-ADR-003
  Scenario: The responses screen shows the parts as text
    Given a stored address answer
    Then the responses screen shows the parts as text, one part on each line, and never as a link

  @F-INP-16 @F-OVW-01 @T-ADR-003 @T-OVW-001
  Scenario: The overview counts and never lists
    Given 3 responses with an address and 2 with a phone number
    Then the overview says "3 answers" for the address and "2 answers" for the phone
    And no address and no number is listed in the overview

  @F-INP-16 @F-HIS-07 @F-IMP-05 @T-ADR-003
  Scenario: The kind is kept by the JSON file and said in the history
    Given an address question with the kind any country
    When the form is exported and imported again
    Then the kind is kept
    And the history says 'Kind of "Address" changed from Singapore to Any country.' when the designer changed it
    And a form file that gives the field "addressKind" to another type is refused with the place and the reason

  @F-INP-16 @F-ADD-03 @T-ADD-004
  Scenario: The Add question list has a row for the phone and the address
    Given the Add question list is open
    Then the row "Phone" has a picture and the line "With country code"
    And the row "Address" has a picture and the line "Singapore or any country"

  @F-INP-16 @T-ADR-001
  Scenario: No address is searched and none is called verified
    Given an address question
    Then the page makes no call to another service to find or check an address
    And no text says that the address was verified
