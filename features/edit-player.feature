@browser
Feature: A parent can put a player right
  The age decides which games come first, so a wrong one matters. A parent changes a
  player's tag, age or character on the parent page, and the child keeps all they earned.

  Scenario: A wrong age is put right, and the games change places
    Given "Comet", age 6, plays on the tablet
    Then "Make 10" comes first on the tablet, marked "For you"
    When a parent changes the age of "Comet" to 10 on the tablet
    Then "Lunar Lander" comes first on the tablet, marked "For you"

  Scenario: An edit keeps all the child has earned
    Given "Orbit", age 11, plays on the tablet
    And "Orbit" has landed mission 1 on the tablet
    When a parent makes "Orbit" into "Nova", age 12, with the character "Dragon", on the tablet
    Then the tablet's hub shows "Nova" with the stars "Orbit" earned
    And nothing else that the tablet keeps has changed

  Scenario: The edit goes online, and stays after another device has synced
    Given "Comet", age 6, plays on the tablet and the laptop with one family code
    When a parent changes the age of "Comet" to 10 on the tablet
    Then the family's online copy says "Comet" is 10
    When the hub reopens on the laptop
    And the hub reopens on the tablet
    Then "Lunar Lander" comes first on the tablet, marked "For you"
    And the family's online copy says "Comet" is 10

  Scenario: An edit made while a sync is on its way is not undone by its answer
    Given "Comet", age 6, plays on the tablet with a family code
    When the hub reopens on the tablet over a slow connection
    And a parent changes the age of "Comet" to 10 on the tablet before the answer comes
    Then "Lunar Lander" comes first on the tablet, marked "For you"
    And the family's online copy says "Comet" is 10

  Scenario: Tapping on while the edit waits changes nothing
    Given "Comet", age 6, plays on the tablet with a family code
    When the hub reopens on the tablet over a slow connection
    And a parent changes the age of "Comet" to 10 on the tablet, and taps age 5 and "Save" while it waits
    Then "Lunar Lander" comes first on the tablet, marked "For you"
    And the family's online copy says "Comet" is 10

  Scenario: Going straight from a treat to "Edit" keeps both
    Given "Comet", age 6, plays on the tablet
    When a parent types the treat "Pizza night" on the tablet, and taps "Edit" for "Comet" at once
    Then the form for "Comet" stays open on the tablet, and "Pizza night" is saved

  Scenario: A new player has to be given an age
    When a parent types the tag "Comet" for the first player on the tablet, and presses Enter
    Then the tablet makes no player, and says "Pick an age first."
    When the parent picks age 10 and taps "Start playing" on the tablet
    Then "Lunar Lander" comes first on the tablet, marked "For you"
