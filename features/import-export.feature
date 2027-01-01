@part2 @area-imp
Feature: The form page, JSON files and previews

  @F-PRV-01
  Scenario: One component from JSON alone
    Given only the JSON of a form with a section, a condition and a required question
    When the form page is shown with no server and no editor
    Then the questions show, the condition hides and shows its question, and Send returns the answers

  @F-PRV-01
  Scenario: The same page serves four places
    Then the fill page, the preview, the history view and the import preview all show the form through the form page

  @F-PRV-01
  Scenario: Typed text survives a hide and a show
    Given a question is hidden by its condition after the person typed in it
    When the condition shows it again
    Then the typed text is back

  @F-PRV-01
  Scenario: A read-only form page sends nothing
    Given the form page is read only
    When the person fills it in and presses Send
    Then nothing is sent and the page says it is a preview

  @F-PRV-02
  Scenario: Preview in the editor
    When the designer opens the preview
    Then the draft is shown as a respondent would see it, with Send off
    When the designer goes back, renames a question and opens the preview again
    Then the new label is shown

  @F-PRV-03
  Scenario: The boundary holds
    When a file of the form page folder imports the backend, the editor, the screens or the hooks
    Then the test fails

  @F-IMP-01
  Scenario: Save a form as a JSON file
    Given a published form "Event feedback" with a closing date
    When the designer saves it as a file
    Then the file name is "Event-feedback.json"
    And the file holds the format number, title, sections, questions, options, conditions and closing date
    And it holds no revision, status, published version, frozen names, times or form id

  @F-IMP-01
  Scenario: The same form gives the same text
    When the designer saves the same form twice
    Then the two files are equal

  @F-IMP-01
  Scenario: The file name is safe
    Given a form titled "../../etc: a/b?"
    When the designer saves it as a file
    Then the file name holds only letters, digits, - and _ before ".json"

  @F-IMP-02
  Scenario: Open a file as a new draft
    Given a file saved from "Event feedback"
    When the designer opens the file
    Then a preview of the form is shown and nothing is stored yet
    When the designer accepts the preview
    Then a new draft with a new id and revision 1 opens
    And its history says "Opened from a file"

  @F-IMP-02
  Scenario Outline: A wrong file is refused with place and reason
    Given a file where <fault>
    When the designer opens it
    Then the screen lists the place "<place>" and a fixed sentence as the reason
    # A place made of item ids is the bare id of the item, as the core reports it.
    And nothing is stored

    Examples:
      | fault                                   | place                    |
      | a question has no label                 | q-aaaa-0001              |
      | a single choice question has no options  | q-aaaa-0001              |
      | a condition points to a missing question | q-aaaa-0002              |
      | the title is empty                      | title                    |
      | the file is not JSON                    | the whole file           |

  @F-IMP-02
  Scenario Outline: Limits of a file
    Given a file with <size>
    When the designer opens it
    Then it is refused

    Examples:
      | size                       |
      | more than 256 KiB          |
      | 101 questions              |
      | 51 sections                |
      | 51 options in one question |

  @F-IMP-02
  Scenario: The reason never repeats the text of the file
    Given a file whose label is a long text with markup
    When the designer opens it and the file is refused for another reason
    Then no reason holds any text of the file

  @F-IMP-03
  Scenario: A file of an older format is converted
    Given a file of format 0 or 1
    When the designer opens it
    Then it is converted and the preview is shown

  @F-IMP-03
  Scenario: A file of a newer format is refused
    Given a file of format 99
    When the designer opens it
    Then the screen says "This file was made by a newer version of Portable Forms."
    And the code is "E_FORMAT_TOO_NEW"

  @F-IMP-03
  Scenario: A file without a format number is read as format 0
    Given a file that has no format number and the old list of questions
    When the designer opens it
    Then it is converted

  @F-IMP-04
  Scenario: Text is text
    Given a file whose label is "<img src=x onerror=alert(1)>" and whose help is a web address
    When the designer opens it and accepts the preview
    Then the label and the help are shown as plain text and no element or link is made from them

  @F-IMP-04
  Scenario Outline: Keys that change an object are refused
    Given a file that has the key "<key>" at "<where>"
    When the designer opens it
    Then it is refused and the place is named

    Examples:
      | key       | where                |
      | __proto__ | the top level        |
      | __proto__ | inside items         |
      | __proto__ | inside a question    |

  @F-IMP-04
  Scenario: An item id that starts with two underscores is refused
    Given a file with a question whose id is "__hidden__1"
    When the designer opens it
    Then it is refused at the id

  @F-IMP-04
  Scenario: Save and open give the same form
    Given any of 200 random valid forms with sections, conditions and all five inputs
    When it is saved and opened
    Then the form is equal apart from the new id
    And a generated valid answer passes the answer check of both forms
