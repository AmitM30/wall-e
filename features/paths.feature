@browser
Feature: Games are arranged as learning paths
  The hub has a row for each path, with its games in the order they teach. On each path one
  game is marked "Next for you". A parent sees the ideas of each path in the same order.

  Scenario: The next step moves on as a child earns stars
    Given "Comet", age 9, plays on the tablet
    Then "Make 10" is marked "Next for you" on the tablet
    And "Push and Roll" is marked "Next for you" on the tablet
    And "Lunar Lander" is not marked on the tablet
    When "Comet" has 9 stars in "Push and Roll" on the tablet
    Then "Push and Roll" is marked "Next for you" on the tablet
    When "Comet" has 10 stars in "Push and Roll" on the tablet
    Then "Lunar Lander" is wrapped on the tablet
    And "Push and Roll" is not marked on the tablet
    When the next day comes on the tablet
    Then "Lunar Lander" is marked "Next for you" on the tablet
    And "Push and Roll" is not marked on the tablet

  Scenario: An older child is not sent back to the games before their own
    Given "Orbit", age 11, plays on the tablet
    And "Orbit" has landed mission 1 on the tablet
    When "Orbit" goes back to the hub on the tablet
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

  Scenario: A long row of games slides under one finger, and sliding never starts a game
    Given "Comet", age 5, has six made-up games on the Art path of the tablet
    When a finger flicks the Art row towards the later games on the tablet
    Then the Art row of the tablet stands 1 tile along, and no game has started
    When a finger flicks the Art row towards the earlier games on the tablet
    Then the Art row of the tablet stands 0 tiles along, and no game has started
    When one finger slides the Art row, a second presses on it and below it, and the first lifts on the tablet
    Then the Art row of the tablet stands 1 tile along, and no game has started
    When the hub has news while a finger is sliding the Art row of the tablet
    Then the Art row of the tablet stands 2 tiles along, and no game has started
    When a finger drags along the Art row while the player's card is open on the tablet
    Then the Art row of the tablet stands 2 tiles along, and no game has started
    When a finger holds the Art row's back arrow while another comes onto it and leaves, on the tablet
    Then the Art row of the tablet stands 1 tile along, and no game has started
    When a finger holds a game while another comes onto it and leaves, on the tablet
    Then the tablet starts the game it tapped
    When "Comet" comes back to the hub from the game on the tablet
    And a thumb rests and moves on the ground while a finger taps a game on the tablet
    Then the tablet starts the game it tapped

  Scenario: The next game on a long row is in view
    Given "Comet", age 5, has six made-up games on the Art path of the tablet
    When news brings "Comet" every star in the first four Art games on the tablet
    Then the Art row of the tablet shows its fifth game, marked "Next for you"
    When "Comet" comes to the hub of the tablet anew
    Then the Art row of the tablet shows its fifth game, marked "Next for you"
