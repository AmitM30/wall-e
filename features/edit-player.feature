@browser
Feature: A parent can put a player right
  Until a child has stars on a path, their age decides which game on it is marked "Next for
  you", so a wrong one matters. A parent changes a player's tag, age or character on the
  parent page, and the child keeps all they earned.

  Scenario: A wrong age is put right, and the mark moves
    Given "Comet", age 6, plays on the tablet
    Then "Make 10" is marked "Next for you" on the tablet
    And "Push and Roll" is wrapped on the tablet
    When a parent changes the age of "Comet" to 13 on the tablet
    Then "Lunar Lander" is marked "Next for you" on the tablet

  Scenario: An edit keeps all the child has earned
    Given "Orbit", age 13, plays on the tablet
    And "Orbit" has landed mission 1 on the tablet
    When a parent makes "Orbit" into "Nova", age 14, with the character "Dragon", on the tablet
    Then the tablet's hub shows "Nova" with the stars "Orbit" earned
    And nothing else that the tablet keeps has changed

  Scenario: An edit on one device shows on the other, and stays there
    Given "Comet", age 6, plays on the tablet and the laptop with one family code
    When a parent changes the age of "Comet" to 13 on the tablet
    Then the family's online copy says "Comet" is 13
    When the hub reopens on the laptop
    Then the laptop keeps "Comet" at age 13
    And "Lunar Lander" is marked "Next for you" on the laptop
    When the hub reopens on the laptop
    And the hub reopens on the tablet
    And the hub reopens on the laptop
    Then the tablet keeps "Comet" at age 13
    And the laptop keeps "Comet" at age 13
    And the family's online copy says "Comet" is 13

  Scenario: An edit made offline reaches the other device later
    Given "Comet", age 6, plays on the tablet and the laptop with one family code
    And the tablet goes offline
    When a parent changes the age of "Comet" to 10 on the tablet
    And the hub reopens on the laptop
    Then the laptop keeps "Comet" at age 6
    When the tablet comes back online and the hub reopens
    Then the family's online copy says "Comet" is 10
    When the hub reopens on the laptop
    Then the laptop keeps "Comet" at age 10

  Scenario: Of two edits, the later one wins on both devices
    Given "Comet", age 6, plays on the tablet and the laptop with one family code
    When a parent changes the age of "Comet" to 10 on the tablet
    And the hub reopens on the laptop
    And a parent changes the age of "Comet" to 13 on the laptop
    And the hub reopens on the tablet
    Then the tablet keeps "Comet" at age 13
    And the laptop keeps "Comet" at age 13
    And the family's online copy says "Comet" is 13

  Scenario: An edit made while a sync is on its way is not undone by its answer
    Given "Comet", age 6, plays on the tablet with a family code
    When the hub reopens on the tablet over a slow connection
    And a parent changes the age of "Comet" to 13 on the tablet before the answer comes
    Then "Lunar Lander" is marked "Next for you" on the tablet
    And the family's online copy says "Comet" is 13

  Scenario: "Save" with an old age on the screen does not undo another device's edit
    Given "Comet", age 6, plays on the tablet and the laptop with one family code
    When a parent changes the age of "Comet" to 10 on the laptop
    And the hub reopens on the tablet over a slow connection
    And a parent opens "Edit" for "Comet" on the tablet, the news arrives, and they tap "Save" with nothing changed
    Then the family's online copy says "Comet" is 10
    And the tablet keeps "Comet" at age 10

  Scenario: A second edit made before the answer comes is the one that stays
    Given "Comet", age 6, plays on the tablet with a family code
    When the hub reopens on the tablet over a slow connection
    And a parent changes the age of "Comet" to 5, then to 13, on the tablet before the answer comes
    Then "Lunar Lander" is marked "Next for you" on the tablet
    And the family's online copy says "Comet" is 13

  Scenario: Going straight from a treat to "Edit" keeps both
    Given "Comet", age 6, plays on the tablet
    When a parent types the treat "Pizza night" on the tablet, and taps "Edit" for "Comet" at once
    Then the form for "Comet" stays open on the tablet, and "Pizza night" is saved

  Scenario: A new player has to be given an age
    When a parent types the tag "Comet" for the first player on the tablet, and presses Enter
    Then the tablet makes no player, and says "Pick an age first."
    When the parent picks age 13 and taps "Start playing" on the tablet
    Then "Lunar Lander" is marked "Next for you" on the tablet
