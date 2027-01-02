@browser
Feature: Make 10 goes straight on to the next level
  A level is six launches. Then the child is back on the level path, where the
  level to play next pulses. Nothing starts by itself.

  Scenario: A finished level leads to the next one on the path
    Given "Comet", age 5, plays on the tablet
    When "Comet" starts Make 10 on the tablet
    And "Comet" finishes the level on the tablet with every launch right first time
    Then the level took six launches
    When "Comet" taps the tick on the tablet
    Then level 2 pulses on the tablet's level path
    When "Comet" starts level 2 from the path on the tablet
    And "Comet" drags the right stack once on the tablet
    Then the tablet has counted one launch, and one more attempt

  Scenario: A level with two sizes of rocket, for a child who played before it was there
    Given the tablet holds progress saved by the previous version
    When the game opens on the tablet
    And "Nova" opens Make 10 on the tablet
    Then levels 1, 2 and 4 are open on the tablet's level path, and no others
    And level 2 pulses on the tablet's level path
    When "Nova" starts level 2 from the path on the tablet
    And "Nova" finishes the level on the tablet with every launch right first time
    Then three of the rockets made 6 and three made 7, never three of one size in a row
    And each tank had as many places as its rocket made
    When "Nova" taps the tick on the tablet
    Then level 3 pulses on the tablet's level path

  Scenario: All mixed has small, middle and big gaps in one level
    Given "Comet", age 5, plays on the tablet
    And "Comet" has got as far as All mixed on the tablet
    When "Comet" opens Make 10 on the tablet
    And "Comet" starts level 7 from the path on the tablet
    And "Comet" finishes the level on the tablet with every launch right first time
    Then the level took six launches
    And two rockets on the tablet had 1 to 3 blocks missing, two 4 to 6 and two 7 to 9

  Scenario: Take away, where full rockets are too heavy to lift off
    Given "Comet", age 5, plays on the tablet
    And "Comet" has got as far as Take away on the tablet
    When "Comet" starts Take away on the tablet
    And "Comet" finishes the level on the tablet with every launch right first time
    Then the level took six launches
    And one rocket of each size from 5 to 10 came to the tablet, every one full
    And the tablet said how many may stay for each of them

  Scenario: The first rocket to take from is a small one, and a finger shows the drag
    Given "Comet", age 5, plays on the tablet
    And "Comet" has got as far as Take away on the tablet
    When "Comet" starts Take away on the tablet
    Then the rocket on the tablet has a tank of 5
    And no crate on the tablet showed before it could be used
    And a finger on the tablet drags the right crate to the rocket

  Scenario: Two fingers on two crates, and leaving in the middle of a take-away round
    Given "Comet", age 5, plays on the tablet
    And the tablet has a touch screen
    And "Comet" has got as far as Take away on the tablet
    When "Comet" starts Take away on the tablet
    And "Comet" picks up two crates on the tablet and lets both go short of the rocket
    Then every crate on the tablet is back in its place
    When "Comet" goes back to the hub while blocks are hopping on the tablet
    And "Comet" starts Take away on the tablet
    Then the tank on the tablet is full again
    And nothing is left over on the tablet
    When "Comet" finishes the level on the tablet with every launch right first time
    Then the level took six launches

  Scenario: Make 20, a full ten and a part in two tanks
    Given "Comet", age 5, plays on the tablet
    And "Comet" has got as far as Make 20 on the tablet
    When "Comet" starts Make 20 on the tablet
    And "Comet" finishes the level on the tablet with every launch right first time
    Then the level took six launches
    And each rocket on the tablet had a full ten and a different part in 20 places
    And the tablet said the ten and the part, and then 20, for each of them

  Scenario: Home while the last rocket is flying keeps the level
    Given "Comet", age 5, plays on the tablet
    When "Comet" starts Make 10 on the tablet
    And "Comet" goes home in the middle of the last launch on the tablet
    Then level 1 of Make 10 has 3 stars saved on the tablet

  Scenario: Home while the last full rocket is flying keeps Take away
    Given "Comet", age 5, plays on the tablet
    And "Comet" has got as far as Take away on the tablet
    When "Comet" starts Take away on the tablet
    And "Comet" goes home in the middle of the last launch on the tablet
    Then level 8 of Make 10 has 3 stars saved on the tablet

  Scenario: With one star, the same level pulses again
    Given "Comet", age 5, plays on the tablet
    When "Comet" starts Make 10 on the tablet
    And "Comet" finishes the level on the tablet with 2 launches wrong at first
    And "Comet" taps the tick on the tablet
    Then level 1 pulses on the tablet's level path
    When "Comet" goes back to the hub on the tablet
    And "Comet" opens Make 10 on the tablet
    Then level 1 pulses on the tablet's level path
