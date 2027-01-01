@part2 @area-his
Feature: History and restore

  Background:
    Given a draft form "Event feedback"

  @F-HIS-01
  Scenario: A saved change is kept in words
    When the designer adds two questions and moves one, and the form is saved
    Then the history has an entry with the time and "2 questions added, 1 moved"

  @F-HIS-01
  Scenario Outline: What the words say
    When the designer <change>
    Then the entry says "<words>"

    Examples:
      | change                           | words                  |
      | renames the form                 | Title changed          |
      | adds a section                   | 1 section added        |
      | deletes a question               | 1 question removed     |
      | changes the label of a question  | 1 question changed     |
      | sets a closing date              | Closing date set       |
      | sets a response limit            | Response limit set     |

  @F-HIS-01
  Scenario: Creating, publishing and restoring are entries too
    When the form is created, published and restored
    Then the history holds a create entry, a publish entry with its version and a restore entry

  @F-HIS-01
  Scenario: The server and the device keep the same entries
    Given the same steps are taken in server mode and in device mode
    Then the lists of entries have the same kinds and summaries

  @F-HIS-01
  Scenario: A failing history write does not fail the save
    Given the history cannot be written
    When the designer saves a change
    Then the save stands and the revision rises

  @F-HIS-02
  Scenario: Changes less than 10 minutes apart are one entry
    Given a change was saved at 10:00
    When another change is saved at 10:09 and 59 seconds after
    Then the history has one entry for both, with the start time of the first

  @F-HIS-02
  Scenario: A pause of 10 minutes starts a new entry
    Given a change was saved at 10:00
    When another change is saved 10 minutes later
    Then the history has two entries

  @F-HIS-02
  Scenario: Publishing closes an entry
    Given an open edit entry
    When the form is published and then changed
    Then the change starts a new entry, although less than 10 minutes passed

  @F-HIS-02
  Scenario: A restore entry takes no later changes
    Given the form was restored a minute ago
    When the designer changes a question
    Then the change is a new entry

  @F-HIS-03
  Scenario: All published versions and the last 50 others are kept
    Given the form has 3 publish entries and 60 edit entries
    When one more change is saved after a long pause
    Then the history holds the 3 publish entries and the newest 50 other entries

  @F-HIS-03
  Scenario: The screen says what is kept
    When the designer opens the history
    Then a sentence says that all published versions and the last 50 other entries are kept

  @F-HIS-03
  Scenario: Deleting a form deletes its history
    Given a form with a history
    When the designer deletes the form
    Then no entry of it is left

  @F-HIS-03
  Scenario: The history does not name a person
    When the designer opens the history
    Then no entry shows a name or an address

  @F-HIS-04
  Scenario: The list, newest first, with versions
    Given a form with edits and two publishes
    When the designer opens the history
    Then the entries are newest first, each with its time and words
    And a publish entry shows its version number

  @F-HIS-04
  Scenario: A form made with Part 1 has an empty history
    Given a stored form made before the history existed
    When the designer opens the history
    Then the screen says "No changes are kept yet."
    And the first save adds two entries: the stored state as it was, and the change
    And the words of the change name only what changed

  @F-HIS-04
  Scenario: More entries than one page
    Given a form with 60 entries
    When the designer opens the history and asks for more
    Then the next page follows without a repeat

  @F-HIS-05
  Scenario: Look at an older state as a working form
    When the designer opens an entry
    Then the screen says "This is how the form looked at" and the time
    And the entry is shown as a working form that sends nothing

  @F-HIS-06
  Scenario: Compare with the current form
    Given an entry from before a question was added, one was removed, one was renamed and one was moved
    When the designer compares it with the current form
    Then the screen lists the question added, the one removed, the one changed with "label" and the one moved

  @F-HIS-06
  Scenario: Nothing differs
    When the designer compares the newest entry with the current form
    Then the screen says "No differences."

  @F-RST-01
  Scenario: Restore an older state
    Given an entry from before three questions were added
    When the designer confirms the restore
    Then the draft is the old state and the revision rose by one
    And a restore entry was added and no entry was removed

  @F-RST-01
  Scenario: The restore says what it does first
    When the designer presses Restore
    Then the screen says "This replaces the draft. Published versions and answers stay. You can go back from the history."

  @F-RST-01
  Scenario: Published versions and answers stay
    Given a published form with an answer
    When an older state is restored
    Then every version and every answer is unchanged

  @F-RST-01
  Scenario: A restore after the form changed elsewhere
    Given the form was saved from another tab after the history was opened
    When the designer confirms the restore
    Then the request is refused with code "E_CONFLICT"
    And the draft is unchanged

  @F-RST-01
  Scenario: After a restore the form can be published
    Given an older state was restored
    When the designer publishes
    Then the next version is published

  @F-RST-02
  Scenario: Frozen names win
    Given "Email" was published with the data name "email"
    And an older entry has the same question with the data name "mail"
    When that entry is restored
    Then the question has the data name "email"
    And the editor lists the name that was changed

  @F-RST-02
  Scenario: A name that is frozen for another question is not taken
    Given the data name "mail" is frozen for a question "Mail"
    And an older entry has a question "Address" with the data name "mail"
    When that entry is restored
    Then "Address" gets the data name "mail_2"

  @F-RST-02
  Scenario: Option values are frozen too
    Given an option was published with the value "yes"
    And an older entry has that option with the value "yes_please"
    When that entry is restored
    Then the option has the value "yes"

  @F-RST-02
  Scenario: The status and the published version stay
    Given a closed form with published version 2
    When an older state is restored
    Then the form is still closed with published version 2
