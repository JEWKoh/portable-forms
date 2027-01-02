@part4 @area-scn
Feature: Scan a paper form

  @F-SCN-06 @T-SCN-001
  Scenario: The scan check reads a form on this device alone
    Given the page "Scan check" of the on-device version
    When a person presses "Check with the built-in form" three times, one after the other
    Then each time it finds 4 circles, 3 squares and 2 lines and reads "Lunch order"
    And it shows how long each step took
    And nothing is sent and nothing comes from another server

  @F-SCN-06 @T-SCN-004
  Scenario: A photo and a PDF are opened, and a wrong file is refused in words
    When a person chooses a file over 20 MB, a PDF of 11 pages or a file that is no picture
    Then the page says why it was refused
    When the person chooses a photo or a PDF of 2 pages
    Then it is made smaller and read

  @F-SCN-06 @T-SCN-005
  Scenario: The page says where it stopped
    Given the browser closed the page while the text was read
    When the person opens the page again
    Then it says that the last check stopped during "Read the text"
