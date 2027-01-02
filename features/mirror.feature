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
    Then the voice on the tablet says "Two mirrors! Make all the sides the same."
    And the tablet shows 3 marks along the top
    And the colours on the tablet stand clear of the speaking character
    When "Mia" paints all 3 pictures by sliding on the tablet
    Then level 5 of Mirror Blocks has 3 stars saved on the tablet

  Scenario: Mirror: A child who copies the ghost finger gets a block
    Given "Mia", age 6, plays on the tablet
    And the tablet has a touch screen
    And "Mia" has the levels before level 3 of Mirror Blocks on the tablet
    When "Mia" starts level 3 of Mirror Blocks with the animals on the tablet
    And "Mia" taps where the ghost finger tapped on the tablet
    Then the tablet has 1 block of the child's

  Scenario: Mirror: A drag from a given block, or from a colour, paints once it reaches the empty side
    Given "Mia", age 5, plays on the tablet
    And the tablet has a touch screen
    When "Mia" starts level 1 of Mirror Blocks with the animals on the tablet
    And "Mia" slides along row 1 from the given side on the tablet
    Then the tablet has blocks in "1:4" and nowhere else

  Scenario: Mirror: On level 2 the finger shows that a touched block lights its twin
    Given "Mia", age 5, plays on the tablet
    And "Mia" has the levels before level 2 of Mirror Blocks on the tablet
    When "Mia" starts level 2 of Mirror Blocks with the animals on the tablet
    Then the ghost finger lights a twin on the tablet
    When "Mia" builds 1 picture of the level on the tablet
    And "Mia" taps the speaking character on the tablet
    Then the voice on the tablet says "Each block has a twin on the other side. Make the other side the same."

  Scenario: Mirror: The fold button asks only when all the blocks are in, and twice at most
    Given "Mia", age 5, plays on the tablet
    When "Mia" starts level 1 of Mirror Blocks with the animals on the tablet
    And "Mia" places one block on the tablet
    Then the fold button on the tablet is lit and still
    When the tablet is left alone for 30 seconds of the game
    Then the fold button on the tablet has not asked
    And the voice on the tablet has said "Make the other side the same." 2 times
    When "Mia" builds what is missing on the tablet
    Then the fold button on the tablet breathes, and the voice says "Fold it!"
    When the tablet is left alone for 60 seconds of the game
    Then the voice on the tablet has said "Fold it!" 2 times

  Scenario: Mirror: Nothing asks for the fold right after a miss
    Given "Mia", age 5, plays on the tablet
    When "Mia" starts level 1 of Mirror Blocks with the animals on the tablet
    And "Mia" puts one block in the wrong place on the tablet, and folds
    And the tablet is left alone for 30 seconds of the game
    Then the fold button on the tablet has not asked

  Scenario: Mirror: The ghost finger comes back after a touch that built nothing
    Given "Mia", age 5, plays on the tablet
    When "Mia" starts level 1 of Mirror Blocks with the animals on the tablet
    And the ghost finger has come on the tablet
    And "Mia" taps a given block on the tablet
    Then the ghost finger comes on the tablet again

  Scenario: Mirror: A resting hand neither fills places nor blocks the child
    Given "Mia", age 5, plays on the tablet
    And the tablet has a touch screen
    When "Mia" starts level 1 of Mirror Blocks with the animals on the tablet
    And "Mia" taps a place on the tablet while a hand rests on another, and the hand lifts
    Then the tablet has 1 block of the child's
    When "Mia" rests a hand on the tablet that shifts one place, and taps elsewhere
    Then the tablet has 2 blocks of the child's

  Scenario: Mirror: Help leaves a block of the wrong colour in sight, and lights the colour wanted
    Given "Mia", age 6, plays on the tablet
    And "Mia" has the levels before level 3 of Mirror Blocks on the tablet
    When "Mia" starts level 3 of Mirror Blocks with the animals on the tablet
    And "Mia" places a block of the wrong colour on the tablet, and folds
    And "Mia" folds again on the tablet
    Then the block of the wrong colour is in sight on the tablet, and the colours wanted glow
    When "Mia" places a block where none belongs on the tablet
    Then that block shakes on the tablet

  Scenario: Mirror: From level 3 a colour is picked from the tray
    Given "Mia", age 6, plays on the tablet
    And "Mia" has the levels before level 3 of Mirror Blocks on the tablet
    When "Mia" starts level 3 of Mirror Blocks with the animals on the tablet
    And "Mia" places a block of the wrong colour on the tablet, and folds
    Then the voice on the tablet says "Something does not match."
    When "Mia" builds what is missing on the tablet, and folds
    Then the picture on the tablet is whole
