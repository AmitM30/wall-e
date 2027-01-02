@browser
Feature: Moon Hopper: choose the number, and the astronaut hops there
  The road is a number line. A wrong tile is hopped to and hopped back from, and after a
  second miss the way is counted and the right tile glows. Nothing is lost by missing.

  Scenario: A child of 5 hops right, misses twice, is shown the way and finishes the level
    Given "Comet", age 5, plays on the tablet
    When "Comet" starts level 1 of Moon Hopper on the tablet
    Then the tablet says which number to hop to
    When "Comet" hops to the right tile on the tablet
    Then the astronaut on the tablet stands there, and 1 mark is filled
    When "Comet" hops to a wrong tile on the tablet
    Then the astronaut on the tablet hops back, and no tile glows
    When "Comet" hops to a wrong tile on the tablet
    Then the tablet counts the way, and the right tile comes to glow
    When "Comet" wins the rest of the level on the tablet
    Then the tablet shows the new badge "Moon hopper"
    And level 1 has 2 stars on the tablet's Moon Hopper, and level 2 is open

  Scenario: Counting on says the number sentence
    Given "Comet", age 5, plays on the tablet
    And "Comet" has got as far as level 3 of Moon Hopper on the tablet
    When "Comet" starts level 3 of Moon Hopper on the tablet
    And "Comet" hops to the right tile on the tablet
    Then the tablet counts the hops and says the sum

  Scenario: A child who counts the tile they stand on is shown how, without a miss
    Given "Comet", age 5, plays on the tablet
    And "Comet" has got as far as level 3 of Moon Hopper on the tablet
    When "Comet" starts level 3 of Moon Hopper on the tablet
    And "Comet" taps the tile the astronaut is on twice on the tablet
    Then the tablet counts the way, and the right tile comes to glow
    And no miss has been counted on the tablet
    When "Comet" hops to the right tile on the tablet
    Then the right tile after the help is no first try on the tablet
