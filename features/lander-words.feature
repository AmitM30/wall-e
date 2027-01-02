@browser
Feature: Lunar Lander brings one idea at a time
  A child reads the end of a flight in five seconds: how it went, and what to try next.
  The rest waits behind "Look closer". No mission shows a word, a unit or a number
  before the mission that teaches it.

  Scenario: The end of a first landing is quick to read
    Given "Orbit", age 13, plays on the tablet
    When "Orbit" lands mission 1 on the tablet
    Then the end card on the tablet says "Soft landing" and "You landed gently."
    And apart from its badges and buttons it has at most 20 words, and no number
    And nothing of the flight can be read behind it

  Scenario: "Look closer" has the rest, and the way back changes nothing
    Given "Orbit", age 13, plays on the tablet
    And "Orbit" has landed mission 1 on the tablet
    When "Orbit" taps "Look closer" on the tablet
    Then the tablet shows how fast they fell and the fuel they used, without a sum or a unit
    When "Orbit" taps "Back" on the tablet
    Then the end card on the tablet is as it was
    And the voice on the tablet has named the new badges once

  Scenario: Numbers wait for the mission that measures
    Given "Orbit", age 13, plays on the tablet
    And "Orbit" has a star on missions 1 to 3 on the tablet
    When "Orbit" flies mission 3 on the tablet
    Then the flight on the tablet shows no speed in numbers and no forces
    When "Orbit" goes back to the hub on the tablet
    And "Orbit" flies mission 8 on the tablet
    Then the flight on the tablet shows the speed in m/s and the forces in newtons

  Scenario: A child who had got further keeps every mission that was open, with its stars
    Given "Orbit", age 13, plays on the tablet
    And "Orbit" has the stars of the first five missions as they were on the tablet
    When "Orbit" opens Lunar Lander on the tablet
    Then the missions 1, 2, 3, 4, 8 and 9 on the tablet are open, and 5 to 7 are not
    And the missions "Measure Mars" and "Heavy cargo" on the tablet keep their stars

  Scenario: With the lever, the push is made to match the pull
    Given "Orbit", age 13, plays on the tablet
    And "Orbit" has a star on missions 1 to 5 on the tablet
    When "Orbit" flies mission 6 on the tablet
    Then the lander on the tablet waits for the lever
    When "Orbit" drags the lever on the tablet to where the push matches the pull
    Then the two arrows on the tablet are the same length, and lit
    And the flight on the tablet ends in a landing
