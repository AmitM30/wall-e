@browser
Feature: Games are arranged as learning paths
  The hub has a row for each path, with its games in the order they teach. On each path one
  game is marked "Next for you". A parent sees the ideas of each path in the same order.

  Scenario: The next step moves on as a child earns stars
    Given "Comet", age 8, plays on the tablet
    Then "Make 10" is marked "Next for you" on the tablet
    And "Push and Roll" is marked "Next for you" on the tablet
    And "Lunar Lander" is not marked on the tablet
    When "Comet" has 9 stars in "Push and Roll" on the tablet
    Then "Push and Roll" is marked "Next for you" on the tablet
    When "Comet" has 10 stars in "Push and Roll" on the tablet
    Then "Lunar Lander" is marked "Next for you" on the tablet
    And "Push and Roll" is not marked on the tablet

  Scenario: A parent sees the order of ideas, on a phone and on the parent page
    Given "Comet", age 8, plays on the tablet
    And "Comet" has 2 stars in "Make 10" on the tablet
    And "Comet" has 4 stars in "Push and Roll" on the tablet
    Then the parent page on the tablet lists the ideas in order
    When a parent makes a family code on the tablet
    And a parent opens the progress page on a phone and enters the family code
    Then the progress page lists the ideas in order, on the phone
