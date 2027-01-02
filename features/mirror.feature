@browser
Feature: Mirror Blocks: build the other side of a picture, then fold it over
  Blocks that match click together. Those that do not, and twins that are not there, wobble
  and stay to be fixed. Nothing is lost by missing. A finger that slides over the empty side paints.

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
    When "Mia" slides a finger from the given side on the tablet
    And "Mia" touches a place on the tablet and the system takes the touch away
    Then the tablet has 2 blocks of the child's
    When "Mia" taps a place on the tablet while a thumb rests on the edge
    Then the tablet has 3 blocks of the child's

  Scenario: Mirror: A finger that slides paints, and one that starts on its own colour takes away
    Given "Mia", age 5, plays on the tablet
    And the tablet has a touch screen
    When "Mia" starts level 1 of Mirror Blocks with the animals on the tablet
    And "Mia" slides along row 1 of the empty side on the tablet
    Then the tablet has blocks in "1:456" and nowhere else
    When "Mia" slides along row 1 of the empty side on the tablet
    Then the tablet has blocks in "" and nowhere else
    When "Mia" slides along row 2 from the right, across the line and off the board, on the tablet
    Then the tablet has blocks in "2:456" and nowhere else
    When "Mia" paints row 3 on the tablet while a thumb rests and another finger taps
    Then the tablet has blocks in "2:456 3:456" and nowhere else
    When "Mia" paints row 5 on the tablet and the system takes the touch away
    And "Mia" slides along row 6 of the empty side on the tablet
    Then the tablet has blocks in "2:456 3:456 5:45 6:456" and nowhere else

  Scenario: Mirror: Level 5 has three pictures, and a child slides through them
    Given "Mia", age 7, plays on the tablet
    And the tablet has a touch screen
    And "Mia" has the levels before level 5 of Mirror Blocks on the tablet
    When "Mia" starts level 5 of Mirror Blocks with the animals on the tablet
    Then the tablet shows 3 marks along the top
    When "Mia" paints all 3 pictures by sliding on the tablet
    Then level 5 of Mirror Blocks has 3 stars saved on the tablet

  Scenario: Mirror: From level 3 a colour is picked from the tray
    Given "Mia", age 6, plays on the tablet
    And "Mia" has the levels before level 3 of Mirror Blocks on the tablet
    When "Mia" starts level 3 of Mirror Blocks with the animals on the tablet
    And "Mia" places a block of the wrong colour on the tablet, and folds
    Then the voice on the tablet says "Something does not match."
    When "Mia" builds what is missing on the tablet, and folds
    Then the picture on the tablet is whole
