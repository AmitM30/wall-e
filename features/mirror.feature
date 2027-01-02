@browser
Feature: Mirror Blocks: build the other side of a picture, then fold it over
  Blocks that match click together. Those that do not, and twins that are not there, wobble
  and stay to be fixed. Nothing is lost by missing.

  Scenario: Mirror: A child of 5 misses once, misses twice and is helped, and finishes the level
    Given "Mia", age 5, plays on the tablet
    When "Mia" starts level 1 of Mirror Blocks with the animals on the tablet
    Then the voice on the tablet says "This is a mirror. Make the other side the same."
    And the tablet shows the shape of the missing side
    When "Mia" taps the fold button on the tablet with nothing built
    Then no try is recorded on the tablet
    When "Mia" builds all but one twin on the tablet, and folds
    Then the voice on the tablet says "Something does not match."
    And nothing glows on the tablet
    When "Mia" folds again on the tablet
    Then the missing twin glows on the tablet
    When "Mia" builds what is missing on the tablet, and folds
    Then the picture on the tablet is whole
    When "Mia" builds the other 5 pictures of the level on the tablet
    Then the tablet shows the one new badge "Mirror maker"
    And level 1 of Mirror Blocks has 2 stars saved on the tablet

  Scenario: Mirror: Home while the last picture comes alive keeps the level
    Given "Mia", age 5, plays on the tablet
    When "Mia" starts level 1 of Mirror Blocks with the space pictures on the tablet
    And "Mia" builds 5 pictures of the level on the tablet
    And "Mia" builds the last picture on the tablet and goes home while it comes alive
    Then level 1 of Mirror Blocks has 3 stars saved on the tablet

  Scenario: Mirror: Home in the middle of a fold costs nothing
    Given "Mia", age 5, plays on the tablet
    When "Mia" starts level 1 of Mirror Blocks with the animals on the tablet
    And "Mia" folds on the tablet and goes home at once
    And "Mia" starts level 1 of Mirror Blocks with the animals on the tablet
    Then the tablet has a new picture with nothing built

  Scenario: Mirror: Fingers: two at once, one that slides off, and one the system takes away
    Given "Mia", age 5, plays on the tablet
    And the tablet has a touch screen
    When "Mia" starts level 1 of Mirror Blocks with the animals on the tablet
    And "Mia" taps two places on the tablet with two fingers at once
    Then the tablet has 2 blocks of the child's
    When "Mia" slides a finger off a place on the tablet
    And "Mia" touches a place on the tablet and the system takes the touch away
    Then the tablet has 2 blocks of the child's
    When "Mia" taps a place on the tablet while a thumb rests on the edge
    Then the tablet has 3 blocks of the child's

  Scenario: Mirror: From level 3 a colour is picked from the tray
    Given "Mia", age 6, plays on the tablet
    And "Mia" has the levels before level 3 of Mirror Blocks on the tablet
    When "Mia" starts level 3 of Mirror Blocks with the animals on the tablet
    And "Mia" places a block of the wrong colour on the tablet, and folds
    Then the voice on the tablet says "Something does not match."
    When "Mia" builds what is missing on the tablet, and folds
    Then the picture on the tablet is whole
