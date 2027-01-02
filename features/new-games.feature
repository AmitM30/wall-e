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
    Then the hub of the tablet is drawn again and on the screen
    And "Lunar Lander" has unwrapped on the tablet, and the voice said so once
    And "Push and Roll" is open on the tablet
    When the next day comes on the tablet
    Then "Lunar Lander" is open on the tablet

  Scenario: The iPad sleeps with the hub on it, and wakes the next morning
    Given "Comet", age 7, plays on the tablet
    When "Comet" has 18 stars in "Make 10" on the tablet
    And "Comet" taps the wrapped "Push and Roll" on the tablet
    Then the voice on the tablet says "A new game opens tomorrow."
    When the date changes on the tablet while the hub stays on the screen
    And the tablet wakes up
    Then "Push and Roll" has unwrapped on the tablet, and the voice said so once

  Scenario: The hub stays on the screen past midnight
    Given "Comet", age 7, plays on the tablet
    When "Comet" has 18 stars in "Make 10" on the tablet
    Then "Push and Roll" is wrapped on the tablet
    When the date changes on the tablet while the hub stays on the screen
    Then "Push and Roll" has unwrapped on the tablet, and the voice said so once

  Scenario: A tap on a present after midnight does not say "tomorrow" again
    Given "Comet", age 7, plays on the tablet
    When "Comet" has 18 stars in "Make 10" on the tablet
    Then "Push and Roll" is wrapped on the tablet
    When the date changes on the tablet while the hub stays on the screen
    And "Comet" taps the wrapped "Push and Roll" on the tablet with nothing else to notice the new day
    Then "Push and Roll" has unwrapped on the tablet, and the voice said so once

  Scenario: With no sound yet, the present waits for a finger
    Given "Comet", age 7, plays on the tablet
    When "Comet" has 18 stars in "Make 10" on the tablet
    And the next day comes on the tablet, and no sound can play before a finger
    Then "Push and Roll" is still wrapped on the tablet some seconds later
    When "Comet" taps "Make 10" on the tablet and comes straight home
    Then "Push and Roll" has unwrapped on the tablet, and the voice said so once

  Scenario: A tablet that slept on the hub hears of the game finished on the laptop
    Given "Comet", age 7, plays on the tablet and the laptop with one family code
    When "Comet" has 15 stars in "Make 10" on the laptop
    And "Comet" finishes level 6 of Make 10 on the laptop
    Then the end of the level on the laptop says "A new game opens tomorrow."
    When the date changes on the tablet while the hub stays on the screen
    And the tablet wakes up
    Then "Push and Roll" has unwrapped on the tablet, and the voice said so once
    And the tablet has synced once since it woke
