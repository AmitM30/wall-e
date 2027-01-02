@browser
Feature: Pixel Plotter: put a block at each point, and a picture comes out
  A point is read across and then up. A wrong square shows its own point beside the one that
  was asked, and goes back. After a second miss the column lights, and then the row.

  Scenario: Across and up swapped, then help, then the level ends with its stars
    Given "Pip", age 10, plays on the tablet
    And the tablet has a touch screen
    When "Pip" starts level 1 of Pixel Plotter on the tablet
    Then the voice on the tablet says "A point is two numbers. First across, then up."
    When "Pip" taps the point the wrong way round on the tablet
    Then the block shows its own point beside the one asked for on the tablet
    And no column or row is lit on the tablet
    When "Pip" taps the point the wrong way round on the tablet
    Then the column lights, and then the row, on the tablet
    When "Pip" plots the rest of the level on the tablet
    Then level 1 of Pixel Plotter has 2 stars saved on the tablet
    And the end screen of Pixel Plotter on the tablet shows the badge "Plotter"

  Scenario: Home while the last picture still shows keeps the level
    Given "Pip", age 10, plays on the tablet
    And the tablet has a touch screen
    When "Pip" starts level 1 of Pixel Plotter on the tablet
    And "Pip" plots the level and goes home at the last block on the tablet
    Then level 1 of Pixel Plotter has 3 stars saved on the tablet

  Scenario: A thumb, a finger that leaves the grid and a touch taken away cost nothing
    Given "Pip", age 10, plays on the tablet
    And the tablet has a touch screen
    When "Pip" starts level 1 of Pixel Plotter on the tablet
    And a thumb rests on the grid of the tablet while "Pip" taps the point
    Then one block is down and nothing counts as a miss on the tablet
    When "Pip" slides off the grid and lets go on the tablet
    And the system takes a touch on the grid of the tablet away
    Then one block is down and nothing counts as a miss on the tablet

  Scenario: A run is dragged from end to end, and a tap costs nothing
    Given "Pip", age 10, plays on the tablet
    And the tablet has a touch screen
    And "Pip" has 5 stars in "Pixel Plotter" on the tablet
    When "Pip" starts level 2 of Pixel Plotter on the tablet
    And "Pip" taps one end of the run on the tablet
    Then no block is down and nothing counts as a miss on the tablet
    When "Pip" drags one square short of the end on the tablet
    Then the wrong end shows its own point on the tablet
    When "Pip" drags the whole run on the tablet
    Then the run is filled on the tablet

  Scenario: Twice the size takes the small block's colour, and four squares
    Given "Pip", age 10, plays on the tablet
    And the tablet has a touch screen
    And "Pip" has 12 stars in "Pixel Plotter" on the tablet
    When "Pip" starts level 4 of Pixel Plotter on the tablet
    And "Pip" taps a square of the block before picking a colour on the tablet
    Then no block is down and nothing counts as a miss on the tablet
    When "Pip" picks the colour and taps one of the four squares on the tablet
    Then one block is down and nothing counts as a miss on the tablet
    When "Pip" drags across the four squares on the tablet
    Then the next small block is asked on the tablet
