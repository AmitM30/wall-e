@browser
Feature: Push and Roll: pull the cart back, so that it stops on the pad
  The pull is the push. Too weak stops short and too strong rolls past. Nothing is lost by
  missing: the cart rolls back by itself, and a ghost marks where it stopped.

  Scenario: A child of 8 misses short, misses long, lands, and the stars show
    Given "Pip", age 8, plays on the tablet
    When "Pip" starts level 1 of Push and Roll on the tablet
    Then the voice on the tablet says "A bigger push goes farther."
    When "Pip" pulls too little for the pad on the tablet
    Then the cart stops short of the pad, and a ghost marks the spot on the tablet
    When "Pip" pulls too much for the pad on the tablet
    Then the cart rolls past the pad, and a ghost marks the spot on the tablet
    When "Pip" pulls just right for the pad on the tablet
    Then the cart stands on the pad on the tablet
    And only the second and the third try so far moved the rating on the tablet
    When "Pip" lands the other two pads at once on the tablet
    Then the tablet shows the new badges "First roll" and "Perfect stop"
    When "Pip" taps the tick of Push and Roll on the tablet
    Then level 1 has 3 stars on the tablet's Push and Roll path, and level 2 pulses
    When "Pip" goes back to the hub on the tablet
    Then the tablet's hub shows 3 of 15 stars for Push and Roll

  Scenario: Home while the stars of the last pad still show keeps the level
    Given "Pip", age 8, plays on the tablet
    When "Pip" starts level 1 of Push and Roll on the tablet
    And "Pip" goes home as soon as the last pad is landed on the tablet
    Then level 1 of Push and Roll has 3 stars saved on the tablet

  Scenario: A thumb on the edge neither blocks the cart nor fires it
    Given "Pip", age 8, plays on the tablet
    And the tablet has a touch screen
    When "Pip" starts level 1 of Push and Roll on the tablet
    And a thumb on the tablet rests on the edge, shifts down and lifts
    Then nothing was launched on the tablet
    When "Pip" pulls the cart 5 clicks on the tablet while a thumb rests on the edge
    Then one try of 5 clicks was launched on the tablet

  Scenario: A hasty press while the cart rolls back takes hold when it is ready
    Given "Pip", age 8, plays on the tablet
    And the tablet has a touch screen
    When "Pip" starts level 1 of Push and Roll on the tablet
    And "Pip" pulls too little for the pad on the tablet
    And "Pip" takes hold of the cart on the tablet while it is still rolling back
    Then the cart follows that finger once it is ready on the tablet

  Scenario: A touch the system takes away costs no try
    Given "Pip", age 8, plays on the tablet
    And the tablet has a touch screen
    When "Pip" starts level 1 of Push and Roll on the tablet
    And "Pip" pulls the cart on the tablet and the system takes the touch away
    Then nothing was launched on the tablet
