@part2 @area-mov
Feature: Moving questions and sections

  Background:
    Given a draft with questions "One", "Two", "Three" and a section "Extras" holding "Four"

  @F-MOV-01
  Scenario: Move a question into a section
    When "One" is moved to the section "Extras" at position 0
    Then "Extras" holds "One", "Four"
    And the top container holds "Two", "Three", "Extras"
    And no other item has changed

  @F-MOV-01
  Scenario: Move inside one list
    When "One" is moved to position 2 of the top container
    Then the top container holds "Two", "Three", "One", "Extras"

  @F-MOV-01
  Scenario: A section moves only in the top container
    When the designer moves the section "Extras" into itself or into another section
    Then the request is refused with code "E_VALIDATION"

  @F-MOV-01
  Scenario: A place that does not exist is refused
    When "One" is moved to position 9 of "Extras"
    Then the request is refused with code "E_VALIDATION"

  @F-MOV-01
  Scenario: A move is allowed when a condition ends up pointing forward
    Given "Three" is shown only when "Two" is "Yes"
    When "Three" is moved before "Two"
    Then the move is made
    And the editor names "Three" as having a condition on a later question

  @F-MOV-02
  Scenario: The possible places are the places that work
    When the possible places of "One" are asked for
    Then the list holds every position in the top container and in "Extras" except where "One" stands
    And moving "One" to any place of the list works
    And moving "One" to a place that is not in the list is refused

  @F-MOV-02
  Scenario: The possible places of a section
    When the possible places of "Extras" are asked for
    Then the list holds positions of the top container only

  @F-MOV-03
  Scenario: Pick up and place
    When the designer taps Move on "One"
    Then every possible place lights up and the list shows short rows, also when the designer moves without dragging
    When the designer taps the lit place inside "Extras"
    Then "One" is in "Extras"
    And a message says "Moved" and an Undo button is shown
    And the focus is on "One"

  @F-MOV-03
  Scenario: Pick up and place with the keyboard
    Given the focus is on the Move button of "One"
    When the designer presses Enter, moves to a lit place with the arrow keys and presses Enter
    Then "One" is at that place
    And a screen reader hears the number of places and then the result

  @F-MOV-03
  Scenario: Cancel changes nothing
    Given "One" is picked up
    When the designer presses Escape
    Then the list is as before and the short rows are gone

  @F-MOV-04
  Scenario: Drag and drop
    When the designer holds "One" and drags it to a lit place
    Then the list keeps its rows at their size while dragging
    And the drop moves "One" with the same command
    And an Undo button is shown

  @F-MOV-04
  Scenario: Drag with a finger
    When the designer pulls the handle of "One" with a finger at once, or rests on it for 250 ms
    Then the drag starts and no text is selected
    And a label with the name follows the finger and the nearest place is marked
    And the page scrolls by itself near its top and bottom edge
    And a drop up to 64 px above or below a place, or 30 px beside it, counts for it

  @F-MOV-04
  Scenario: Nothing else on the page moves during a drag
    Given a published form scrolled to its end, with a section "Extras" that holds no question
    When the designer holds "One" with a finger, drags it to the last place and drops it
    Then no heading, row, section or button changes its place on the screen
    And no section opens by itself
    And "Moved" and Undo are shown over the lower edge of the screen

  @F-MOV-04
  Scenario: A drop on a place that is not lit changes nothing
    When the designer drops "One" outside every lit place
    Then the list is as before

  @F-MOV-04
  Scenario: The order survives a reload
    Given "One" was moved by a drop
    When the page is reloaded
    Then the order is as after the drop

  @F-MOV-04
  Scenario: Undo after a move
    Given "One" was moved by a drop
    When the designer presses Undo
    Then "One" is back where it was

  @F-MOV-05
  Scenario: Down crosses the end of a section
    Given "Four" is the last question of "Extras" and "Extras" is the last item
    When the designer presses Down on "Four"
    Then the button is not offered, because "Four" is last

  @F-MOV-05
  Scenario: Up moves to the end of the section above
    Given "Five" is the first question after the section "Extras"
    When the designer presses Up on "Five"
    Then "Five" is the last question of "Extras"

  @F-MOV-05
  Scenario: The ends have no button
    Then the first question has no Up and the last question has no Down

  @F-A11Y-01
  Scenario: Nothing behind an open question can be reached on a phone
    Given a phone screen
    When the designer opens a question
    Then the list, the toolbar and the Delete form button are inert
    And pressing Tab many times never focuses a control behind the question

  @F-A11Y-01
  Scenario: Focus returns to the row
    Given a phone screen and an open question
    When the designer presses Back
    Then the list can be reached again and the focus is on the row that was opened

  @F-A11Y-01
  Scenario: The pick-up mode and the history screen follow the same rule
    When the pick-up mode or a dialog covers other controls
    Then those controls are inert

  @F-A11Y-01
  Scenario: Focus rings are visible
    When a control is focused with the keyboard
    Then it shows a focus ring
