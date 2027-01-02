@browser
Feature: A new game opens the next day
  A child does not finish one game and start the next on the same day. A game that is not open
  yet stands on the hub as a wrapped present, and the game says when it opens.

  Scenario: Finish a game today, and the next one is open tomorrow
    Given "Comet", age 7, plays on the tablet
    Then "Push and Roll" is wrapped on the tablet
    When "Comet" taps the wrapped "Push and Roll" on the tablet
    Then the voice on the tablet says "Get more stars to open this present."
    And no game has started on the tablet
    Given "Comet" has 15 stars in "Make 10" on the tablet
    When "Comet" finishes level 6 of Make 10 on the tablet
    Then the end of the level on the tablet says "A new game opens tomorrow."
    When "Comet" goes back to the hub on the tablet from Make 10
    Then "Push and Roll" is wrapped on the tablet
    When "Comet" taps the wrapped "Push and Roll" on the tablet
    Then the voice on the tablet says "A new game opens tomorrow."
    And no game has started on the tablet
    When the next day comes on the tablet
    And the hub has news while the present on the tablet is still on
    Then "Push and Roll" has unwrapped on the tablet, and the voice said so once
    And "Push and Roll" is marked "Next for you" on the tablet
    When the hub reopens on the tablet
    Then "Push and Roll" is open on the tablet
    And nothing unwraps on the tablet

  Scenario: A game with a star is never wrapped
    Given "Comet", age 5, plays on the tablet
    Then "Lunar Lander" is wrapped on the tablet
    When "Comet" has 1 stars in "Lunar Lander" on the tablet
    Then "Lunar Lander" is open on the tablet
    And "Push and Roll" is open on the tablet

  Scenario: A parent opens a game at once
    Given "Comet", age 5, plays on the tablet
    When a parent taps "Open now" for "Lunar Lander" and "Comet" on the tablet
    Then "Lunar Lander" has unwrapped on the tablet, and the voice said so once
    And "Push and Roll" is open on the tablet
    When the next day comes on the tablet
    Then "Lunar Lander" is open on the tablet
