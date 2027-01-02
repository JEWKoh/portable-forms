@part5 @area-wiz
Feature: Long forms and wizards

  Background:
    Given the designer has a draft "Volunteer application" with 40 questions in 4 Sections

  @F-LYT-01 @T-LYT-001
  Scenario: Change the layout and lose nothing
    When the designer chooses "Wizard: one Page at a time" under "Layout"
    And then chooses "One long page" again
    Then every question, condition and data name is the same as before
    And in the Wizard only the open Page was drawn

  @F-LYT-02 @T-LYT-002
  Scenario: One long page loads all or as you scroll
    When the designer leaves "Load all" on
    Then the fill page draws every question at once
    When the designer chooses "Load as you scroll"
    Then the fill page draws the first questions and the next ones before the person reaches the end

  @F-LYT-03 @T-LYT-003
  Scenario: From 30 questions the editor suggests, in order, and never acts alone
    When the form has 30 questions
    Then the editor suggests to remove a question nobody needs, then to split into Sections or a Wizard, and last "Load as you scroll"
    And the layout is not changed by the editor

  @F-LOD-01 @T-LOD-001
  Scenario: The form is fetched once
    Given a form set to "Load as you scroll"
    When a person opens the fill page and scrolls to the end
    Then the form was fetched once, as one JSON

  @F-LOD-02 @T-LOD-002
  Scenario Outline: What is drawn stays drawn
    Given a form set to "Load as you scroll" with <shape>
    When a person scrolls down and back up
    Then the page draws <unit> at a time and keeps what was drawn

    Examples:
      | shape           | unit                |
      | 4 Sections      | whole Sections      |
      | 40 loose questions | 10 questions |

  @F-LOD-03 @T-LOD-003
  Scenario: Checks use the whole form
    Given a form set to "Load as you scroll" with a required question in the last Section
    When a person presses Send at the top
    Then the last Section is drawn and the focus goes to its mistake
    And a condition on a question that is not drawn still hides or shows its follower

  @F-LOD-04 @T-LOD-004
  Scenario: Keyboard, screen reader, search and print
    Given a form set to "Load as you scroll"
    Then the page says how many questions there are
    When the person presses "Show all questions"
    Then every question is drawn
    And printing draws all of them

  @F-LOD-05 @T-LOD-005
  Scenario: Typed answers stay after a reload
    Given a form set to "Load as you scroll" and an answer typed in a drawn question
    When the person reloads the page
    Then the answer is still there

  @F-WIZ-01 @T-WIZ-001
  Scenario: Next checks and Back never does
    Given a Wizard with a required question on its first Page
    When the person presses Next with it empty
    Then the mistake shows under the field and the Page does not change
    When the person fills it, goes on, and presses Back
    Then nothing is checked and nothing is lost

  @F-WIZ-02 @T-WIZ-002
  Scenario: Progress in words
    Given a Wizard of 4 Pages where Page 3 is hidden by a condition
    Then the first Page says "Step 1 of 3" with its title
    And the title of the browser page holds the step and the title

  @F-WIZ-03 @T-WIZ-003
  Scenario: The focus goes to the title of the Page
    When the person presses Next or Back
    Then the focus is on the title of the new Page

  @F-WIZ-04 @T-WIZ-004
  Scenario: One response at the end
    Given a Wizard that the person has filled to the end
    When the person sends it
    Then one response is sent
    And the server checks the whole form again

  @F-WIZ-05 @T-WIZ-005
  Scenario: Choosing never moves on
    Given a Wizard with a choice question on its first Page
    When the person chooses an answer
    Then the Page does not change and nothing is sent

  @F-STG-01 @T-STG-001
  Scenario: A completed Stage is saved on this device
    Given a Wizard with 2 Stages, and the first is completed
    When the person reloads the page
    Then the person continues at the same Page
    And the page says the answers are kept in this browser, on this device, until the form is sent or the browser data is cleared
    And the first Stage can be opened and changed until the form is sent

  @F-CND-09 @T-CND-013
  Scenario: A condition on a Section, Page or Stage
    Given a Section, a Page and a Stage that each show only when an earlier answer is "Yes"
    When the answer is "No"
    Then they are hidden, their questions are not required and not sent and not stored
    And a condition on a later question is refused

  @F-MSG-01 @T-MSG-001
  Scenario: A count of mistakes and a way to the first
    Given a long page with 3 wrong answers
    When the person presses Send
    Then above the button a visible line says "3 answers need checking"
    And "Go to the first one" moves the focus to the first mistake
    And a screen reader hears the line

  @F-MSG-02 @T-MSG-002
  Scenario: A mistake goes when the answer is right
    Given a shown mistake
    When the person corrects the answer
    Then the mistake goes away and nothing typed is lost

  @F-EDT-01 @T-EDT-001
  Scenario: Add, rename, move, copy and delete Pages and Stages
    Given a Wizard
    When the designer adds, renames, moves, copies and deletes a Page and a Stage
    And moves a question from one Page to another with the move command
    Then each change is one step of Undo

  @F-EDT-02 @T-EDT-002
  Scenario: Split a long Page
    Given a Page with 3 Sections
    When the designer asks to split it
    Then the editor suggests one Page per Section

  @F-EDT-03 @T-EDT-003
  Scenario: Back to one long page keeps the Sections
    Given a Wizard with a Page "Your details" holding loose questions and a Section "Contact"
    When the designer chooses "One long page"
    Then "Contact" is kept and the loose questions become a Section "Your details"

  @F-EDT-03 @T-EDT-003
  Scenario: The change waits at 50 Sections
    Given a Wizard whose change would give more than 50 Sections
    When the designer chooses "One long page"
    Then nothing changes and the editor says so

  @F-EDT-04 @T-EDT-004
  Scenario: Preview shows the layout
    Given a form with the layout "Wizard: one Page at a time"
    When the designer opens Preview
    Then Preview shows one Page with Next and Back

  @F-FMT-01 @T-FMT-004
  Scenario: Format 4 and old forms
    When a form of format 3 is read
    Then it is converted to format 4 as "One long page, load all"
    And Pages and Stages are containers in the same map of items

  @F-FMT-02 @T-FMT-005
  Scenario: The layout is frozen with the version
    Given a published form
    When the designer changes the layout and publishes again
    Then the first version keeps its layout and the second has the new one

  @F-FMT-03 @T-FMT-006
  Scenario: Responses, CSV and data names stay flat
    Given answers to a form with Stages and Pages
    Then the response, the CSV and the data names have no Page or Stage in them

  @F-FMT-04 @T-FMT-007
  Scenario Outline: The limits
    When a form or a JSON file has <count> <thing>
    Then the server answers E_LIMIT and the file is refused

    Examples:
      | count | thing     |
      | 101   | questions |
      | 51    | Sections  |
      | 21    | Pages     |
      | 11    | Stages    |

  @F-DCL-01 @T-DCL-001
  Scenario: A declaration page
    Given a declaration Page with the text, "I agree", a full name and a date
    When the person sends it without "I agree"
    Then the mistake says so
    And the wording is frozen with the published version
    And a scan that holds "I declare" suggests this page

  @F-RVW-01 @T-RVW-001
  Scenario: The Page to check all answers
    Given a Wizard with 2 Stages
    When the first Stage is completed
    Then it does not show its answers again
    When the person reaches the Page to check answers
    Then every answer is there with "Change"
    When the person changes one and presses Next
    Then the person is back on the Page to check answers

  @F-INF-01 @T-INF-001
  Scenario: Information text and the closing Page
    Given an information text that shows an earlier answer
    Then the text shows the answer as plain text
    When the person sends the form
    Then the closing Page says "Your answer was sent." unless the designer wrote other words

  @F-TST-01 @T-TST-001
  Scenario Outline: The same response in every layout
    Given the same answers to one form
    When they are sent in the layout <layout>
    Then the response is the same

    Examples:
      | layout                |
      | One long page, load all |
      | Load as you scroll    |
      | Wizard                |
      | Wizard with Stages    |

  @F-TST-02 @T-TST-002
  Scenario: 100 questions in all layouts, measured
    Given a form of 100 questions on a slowed processor
    When it is opened in each layout
    Then the time until the first question can be used is written down

  @F-TST-03 @T-TST-003
  Scenario: Attack tests and axe on every layout
    When the attack tests and axe run on each layout
    Then nothing is found

  @F-TST-04 @T-TST-004
  Scenario: A mistake does not move a button under a click
    Given a real click on Send or Next
    When a mistake appears between press and release
    Then the button has not moved and the click counts

  @F-PAL-01 @T-PAL-001
  Scenario: Drag an input from the panel
    Given a wide screen
    When the designer drags an input to a place between two questions, into a Section, a Page and a Stage
    Then the question lands there, as one step of Undo

  @F-PAL-02 @T-PAL-002
  Scenario: The + at every place
    When the designer presses + between two questions, at the start and at the end
    Then the Add question list opens and the new question lands at that place

  @F-PAL-03 @T-PAL-003
  Scenario: The panel makes room for an open question
    Given a wide screen and an open question
    Then the panel of inputs is narrower and the form is not narrower than before

  @F-PAL-04 @T-PAL-004
  Scenario: Add question adds at the end
    Given a form with 100 questions
    When the designer uses "Add question", the panel or +
    Then no way adds a 101st question

  @F-TLB-01 @T-TLB-001
  Scenario: One toolbar of one line
    When the designer scrolls the page at 320 px
    Then the toolbar is one line and stays at the top

  @F-TLB-02 @T-TLB-002
  Scenario: Icon alone or icon and word
    Then Undo, Redo, Preview, Copy, Delete, Move up, Move down and More are icons alone
    And Publish is a word and the other actions have an icon and a word

  @F-TLB-03 @T-TLB-003
  Scenario: What is behind More and the new names
    When the designer opens More
    Then it holds Close automatically, Close form now, Export form, History, and Delete form last and apart
    And the forms list says "Import form"
    And the button for responses says "Export CSV"

  @F-TLB-04 @T-TLB-004
  Scenario: Names and targets of icons
    Then every icon alone has a name for a screen reader, shown on hover and on focus
    And every target is at least 44 px

  @F-TLB-05 @T-TLB-005
  Scenario: The save state stays as words
    When the designer changes the form
    Then the toolbar says "All changes saved" in words

  @F-ADR-01 @T-ADR-004
  Scenario: The country without the calling code
    When a person opens the country field of an address
    Then it shows "Singapore" and not "Singapore (+65)"
    And the phone keeps the code

  @F-RAT-01 @T-RAT-002
  Scenario: The switch for half stars
    Given a star rating
    Then "Allow half stars" stands beside "Number of stars" and is off
    And a form without the setting keeps whole stars

  @F-RAT-02 @T-RAT-003
  Scenario: Tap, tap again, tap again
    Given a star rating that allows half stars
    When a person taps the 3rd star, then the same star twice more
    Then the answers are 3, then 2.5, then 3
    And the line "Tap the same star again for half a star" stands under the question
    And the smallest answer is 0.5

  @F-RAT-03 @T-RAT-004
  Scenario: Keys and drawing
    Given a star rating that allows half stars with 3.5 chosen
    When a person presses an arrow key
    Then the value moves by half a star
    And a half star is drawn as half a shape
    And a screen reader hears "3.5 of 5 stars"

  @F-RAT-04 @T-RAT-005
  Scenario: Halves are stored as text
    Given an answer "3.5"
    Then the server takes it only when the published version allows halves
    And the CSV and the overview show 3.5

  @F-RAT-05 @T-RAT-006
  Scenario: The setting belongs to format 4
    When the designer turns the switch off and publishes
    Then only the new version has whole stars and given answers stay as they are
    And a form of format 3 opens after the change with whole stars
