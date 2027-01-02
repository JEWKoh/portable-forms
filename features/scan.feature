@part4 @area-scn
Feature: Scan a paper form

  @F-SCN-07 @F-SCN-09 @T-SCN-001
  Scenario: From paper to a form
    Given a PDF of a paper form with 16 questions, 8 of them with a star
    When a person opens "From a scan" in the list of forms and chooses the PDF
    Then the review says "16 questions. 8 still need a check. 8 of 16 are required."
    When the person accepts each question that is marked, with the keyboard
    And presses "Open in the editor"
    Then the form is open in the editor with its sections and questions
    And nothing was sent and nothing came from another server

  @F-SCN-07 @T-SCN-004
  Scenario: A wrong file is refused in words
    When a person chooses a file over 20 MB, a PDF of 11 pages, a broken PDF or a file that is no picture
    Then the page says why it was refused

  @F-SCN-07 @T-SCN-008 @T-SCN-014
  Scenario: A poor photo is named first
    When a person chooses a photo that is blurred and dark
    Then the page says so before it reads the words
    And offers "Take another picture" and "Use it anyway"

  @F-SCN-07 @T-SCN-005
  Scenario: The page says where it stopped
    Given the browser closed the page while page 2 of 4 was read
    When the person opens the page again
    Then it says where it stopped and suggests a computer or an empty form

  @F-SCN-08 @T-SCN-007 @T-SCN-010
  Scenario: Our test forms give their questions
    Given the test forms with the list of questions that each should give
    When each of them is read
    Then at least as many questions are right as the limit of that form says

  @F-SCN-01 @T-SCN-011 @T-SCN-016
  Scenario: Required only when the paper says so
    Given a paper with "Email *" and "Notes"
    Then Email is required and marked "Please check", and Notes is not required

  @F-SCN-02 @T-SCN-011 @T-SCN-016
  Scenario: What is for the office is left out
    Given a paper with "For office use only" and a line "Checked by" under it
    Then "Checked by" is no question, and "Not used" says why

  @F-SCN-03 @T-SCN-010 @T-SCN-016
  Scenario: A table
    Given a paper with a table of two columns and two empty rows
    Then the review says "This table became 4 questions. Each cell is its own question."
    And they can be accepted or removed together

  @F-SCN-04 @T-SCN-011 @T-SCN-012
  Scenario: Two halves of a name
    Given a paper that asks for "Given name" and "Family name"
    Then the review offers "Merge into one question: Name"

  @F-SCN-05 @F-SCN-09 @T-SCN-009 @T-SCN-012 @T-SCN-016
  Scenario: Correct what was found
    When a person removes, merges, splits or adds a question
    Then the count follows and "Undo" takes the step back
    And the page asks "Which question can go?"

  @F-SCN-07 @T-SCN-017 @T-SCN-018
  Scenario: With the server
    Given a build for the server that holds the scan
    When a person makes a form from a scan
    Then it is stored by the server

  @F-SUG-02 @T-SUG-003 @T-SUG-004
  Scenario: Let the browser fill this in
    Given a short text with the label "Full name"
    Then the editor offers "Let the browser fill this in (name)", and it is off
    When the designer switches it on and publishes
    Then the browser of a person who fills in the form can offer their name
